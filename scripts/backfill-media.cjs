// Back-fill: adds the screenshots and recordings of older runs to OneDrive
// (Reeve, 2026-12-08). Runs migrated before November 2026 went to OneDrive as
// results only ("reportOnly": true), so the results page shows no pictures for
// them and this computer holds the only copy.
//
// Only runs the OneDrive keep rule still protects are back-filled: among the
// newest 3 for their brand + country, OR 90 days old or newer, OR pinned
// (keep.txt / .keep). Back-filling anything else would be pointless — the
// retention clean-up would remove it again straight away.
//
// For each such run that has no recordings in OneDrive and whose run folder is
// still on this computer:
//   1. the run's pictures and videos are built from the local results.json in a
//      temporary folder (same builder and animation settings as a normal upload);
//   2. every row of the new build is matched to the same row of the existing
//      OneDrive report.json (same spec file, position, id, name, status and
//      exact duration). If ANY row does not match, that run is skipped and listed —
//      the results are never changed;
//   3. the files are copied in, then report.json gets the file names
//      (shot / shots / video / anim) added to its rows, "reportOnly" removed and
//      "mediaBackfilled" set to today's date. Nothing else in report.json
//      changes; data.json and pin files are never touched;
//   4. if the day has a combined report (Data/<BRAND>/<date>/report.json) it is
//      rebuilt from the day's per-country reports so it names the files too;
//   5. the new files are marked online-only so they leave this computer once
//      OneDrive has uploaded them.
//
// Default is a DRY RUN: it lists the runs and the size. Add --apply to write.
//   node scripts/backfill-media.cjs                [--brand SC] [--apply]
//   options: --dir <Data folder>  --root "Test Reports"  --today YYYY-MM-DD
// The STAGING copy refuses --apply on any folder outside the system temp folder.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildRun, combine } = require('./build-report-data.cjs');
const { readPin } = require('../helpers/run-pin.cjs');
const { ageInDays } = require('./retention-cleanup.cjs');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RECORDING_EXT = /\.(webp|gif|webm)$/i;
const KEEP_LAST = 3;
const KEEP_DAYS = 90;
const MEDIA_FIELDS = ['shot', 'shots', 'video', 'anim', 'gif'];

const dirsIn = d => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name) : []);
const hasRecordings = dir => fs.existsSync(dir) && fs.readdirSync(dir, { withFileTypes: true })
  .some(e => (e.isFile() ? RECORDING_EXT.test(e.name) : hasRecordings(path.join(dir, e.name))));
const mb = n => `${(n / 1024 / 1024).toFixed(1)} MB`;

// The local results.json files that may be the run that was uploaded.
// report.json's "run" names a run-HH-MM-SS folder, or says "test-results" —
// which the pre-November migration wrote for every run, including ones kept in
// their own run-HH-MM-SS folder. So when "run" doesn't point at a folder, every
// results.json of that day is a candidate, and backfillRun uses the one whose
// results match OneDrive row for row.
function localResultsCandidates(root, brand, geo, date, run) {
  const day = path.join(root, brand, geo, date);
  if (run && run !== 'test-results') {
    const p = path.join(day, run, 'test-results', 'results.json');
    if (fs.existsSync(p)) return [p];
  }
  return [path.join(day, 'test-results', 'results.json'),
    ...dirsIn(day).filter(d => /^run-/.test(d)).sort().reverse().map(d => path.join(day, d, 'test-results', 'results.json'))]
    .filter(p => fs.existsSync(p));
}

// Rough size of what would be copied: the recordings and screenshots the
// results.json points at (animations come on top, usually under 3.5 MB each).
function estimateBytes(resultsPath) {
  const dir = path.dirname(resultsPath);
  let bytes = 0;
  const walk = p => {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const q = path.join(p, e.name);
      if (e.isDirectory()) walk(q);
      else if (/\.(webm|png|jpe?g)$/i.test(e.name)) bytes += fs.statSync(q).size;
    }
  };
  walk(dir);
  return bytes;
}

/** Runs to back-fill, and the ones that can't be. Reads only. */
function planBackfill(dataDir, root, { today, brands = null } = {}) {
  const runs = [];
  const noLocalCopy = [];
  for (const brand of brands ?? dirsIn(dataDir).filter(b => !b.startsWith('_') && !b.startsWith('.'))) {
    const brandDir = path.join(dataDir, brand);
    const dates = dirsIn(brandDir).filter(d => DATE_RE.test(d)).sort().reverse();
    const geos = new Set();
    for (const d of dates) for (const g of dirsIn(path.join(brandDir, d))) if (!g.startsWith('_') && !g.startsWith('.')) geos.add(g);
    for (const geo of geos) {
      const withResults = dates.filter(d => fs.existsSync(path.join(brandDir, d, geo, 'report.json')));
      withResults.forEach((date, i) => {
        const dir = path.join(brandDir, date, geo);
        const kept = i < KEEP_LAST || ageInDays(date, today) <= KEEP_DAYS || readPin(dir) !== null;
        if (!kept || hasRecordings(dir)) return;
        let report;
        try { report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')); } catch { noLocalCopy.push(`${brand} ${geo} ${date} (report.json unreadable)`); return; }
        const candidates = localResultsCandidates(root, brand, geo, date, report.run);
        if (!candidates.length) { noLocalCopy.push(`${brand} ${geo} ${date}`); return; }
        runs.push({ brand, geo, date, dir, run: report.run, candidates, estBytes: estimateBytes(candidates[0]) });
      });
    }
  }
  return { runs, noLocalCopy };
}

const rowsOf = report => (report.specs ?? []).flatMap(s => (s.tests ?? []).map(t => ({ file: s.file, t })));

// Adds the new build's file names to the existing rows, in place. Returns null
// when every row matched, or a reason when the run must be skipped.
function mergeMedia(existing, built) {
  const a = rowsOf(existing);
  const b = rowsOf(built);
  if (a.length !== b.length) return `row count differs (OneDrive ${a.length}, this computer ${b.length})`;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    // Same check, same attempt: file, id, name, status and the exact duration.
    // "retry" is compared only when OneDrive has it — the pre-November
    // migration left it out of retried rows (seen on LP UK 2026-08-27).
    const same = x.file === y.file && x.t.id === y.t.id && x.t.name === y.t.name &&
      x.t.status === y.t.status && x.t.ms === y.t.ms &&
      (x.t.retry === undefined || x.t.retry === (y.t.retry ?? 0));
    if (!same) return `row ${i + 1} differs (${x.file} ${x.t.id || x.t.name} vs ${y.file} ${y.t.id || y.t.name})`;
  }
  b.forEach((y, i) => { for (const f of MEDIA_FIELDS) if (y.t[f] !== undefined) a[i].t[f] = y.t[f]; });
  return null;
}

// Which local results.json is the uploaded run: the first candidate whose
// results match OneDrive row for row (checked without animations, so it is quick).
function matchingResults(r, existing) {
  const reasons = [];
  for (const p of r.candidates) {
    const probe = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-backfill-probe-'));
    try {
      buildRun(p, { out: probe, brand: r.brand, geo: r.geo, date: r.date, run: r.run, 'no-gif': true });
      const why = mergeMedia(JSON.parse(JSON.stringify(existing)), JSON.parse(fs.readFileSync(path.join(probe, 'report.json'), 'utf8')));
      if (!why) return { path: p };
      reasons.push(`${path.basename(path.dirname(path.dirname(p))) === r.date ? 'test-results' : path.basename(path.dirname(path.dirname(p)))}: ${why}`);
    } finally {
      fs.rmSync(probe, { recursive: true, force: true });
    }
  }
  return { why: reasons.join('; ') || 'no local results.json' };
}

function backfillRun(r, { today, noGif = false, markOnline = null }) {
  const reportPath = path.join(r.dir, 'report.json');
  const existing = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const match = matchingResults(r, existing);
  if (!match.path) return { ok: false, why: match.why };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-backfill-'));
  try {
    const built = buildRun(match.path, { out: work, brand: r.brand, geo: r.geo, date: r.date, run: r.run, 'no-gif': noGif });
    const builtReport = JSON.parse(fs.readFileSync(path.join(work, 'report.json'), 'utf8'));
    const why = mergeMedia(existing, builtReport);
    if (why) return { ok: false, why };
    // Files first, report.json last: a stop half-way never leaves report.json
    // naming files that are not there.
    let files = 0;
    let bytes = 0;
    for (const name of fs.readdirSync(work)) {
      if (name === 'report.json') continue;
      fs.copyFileSync(path.join(work, name), path.join(r.dir, name));
      files++;
      bytes += fs.statSync(path.join(work, name)).size;
    }
    delete existing.reportOnly;
    delete existing.mediaCleared; // its pictures are back
    existing.mediaBackfilled = today;
    fs.writeFileSync(reportPath, JSON.stringify(existing));
    // The day's combined report, if there is one, names the files too.
    const dayDir = path.dirname(r.dir);
    if (fs.existsSync(path.join(dayDir, 'report.json'))) {
      const parts = dirsIn(dayDir).map(g => path.join(dayDir, g, 'report.json')).filter(p => fs.existsSync(p));
      combine(path.join(dayDir, 'report.json'), parts);
    }
    if (markOnline) markOnline([r.dir]);
    return { ok: true, files, bytes, problems: built.log.filter(l => /missing|failed|still/i.test(l)) };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

function isInside(child, parent) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function main(argv) {
  const ROOT = path.join(__dirname, '..');
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const { isStaging } = require('../helpers/staging.cjs');
  const arg = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const apply = argv.includes('--apply');
  const today = arg('--today') || localToday();
  const root = arg('--root') ? path.resolve(arg('--root')) : path.join(ROOT, 'Test Reports');
  const brand = arg('--brand');
  if (brand && !/^[A-Za-z0-9]+$/.test(brand)) throw new Error(`Invalid brand: ${brand}`);
  let dataDir = arg('--dir');
  if (!dataDir) {
    if (isStaging()) dataDir = path.join(os.tmpdir(), 'qa-onedrive-staging', 'Data');
    else dataDir = process.env.ONEDRIVE_QA_DIR;
  }
  if (!dataDir || !fs.existsSync(dataDir)) throw new Error(`OneDrive folder not found (${dataDir || 'ONEDRIVE_QA_DIR not set'}). Nothing was written.`);
  if (apply && isStaging() && !isInside(dataDir, os.tmpdir())) {
    throw new Error(`STAGING never writes to a real OneDrive folder (${dataDir}). Run without --apply for a dry run, or use the live copy. Nothing was written.`);
  }

  const plan = planBackfill(dataDir, root, { today, brands: brand ? [brand] : null });
  console.log(`${apply ? 'BACK-FILL' : 'DRY RUN (nothing written)'}: ${dataDir}`);
  console.log('Runs the keep rule protects (newest 3 per brand + country, 90 days or newer, or pinned) that have results but no pictures in OneDrive:\n');
  for (const r of plan.runs) console.log(`  ${`${r.brand} ${r.geo} ${r.date}`.padEnd(24)} ${mb(r.estBytes)} of recordings and screenshots on this computer`);
  if (plan.noLocalCopy.length) console.log(`\nCannot back-fill, the run is no longer on this computer: ${plan.noLocalCopy.join(', ')}`);
  const est = plan.runs.reduce((n, r) => n + r.estBytes, 0);
  console.log(`\n${plan.runs.length} runs, about ${mb(est)} plus an animated WebP of each recording.`);
  if (!apply) { if (plan.runs.length) console.log('Dry run only. Add --apply to back-fill.'); return; }

  const { markOnlineOnly } = require('../helpers/onedrive-upload.cjs');
  let done = 0;
  let bytes = 0;
  const skipped = [];
  for (const r of plan.runs) {
    const t0 = Date.now();
    try {
      const res = backfillRun(r, { today, markOnline: isStaging() ? null : markOnlineOnly });
      if (!res.ok) { skipped.push(`${r.brand} ${r.geo} ${r.date}: ${res.why}`); console.log(`  skipped ${r.brand} ${r.geo} ${r.date}: ${res.why}`); continue; }
      done++;
      bytes += res.bytes;
      console.log(`  done    ${r.brand} ${r.geo} ${r.date}: ${res.files} files, ${mb(res.bytes)} (${Math.round((Date.now() - t0) / 1000)}s)${res.problems.length ? ` — ${res.problems.join('; ')}` : ''}`);
    } catch (err) {
      skipped.push(`${r.brand} ${r.geo} ${r.date}: ${err.message}`);
      console.log(`  failed  ${r.brand} ${r.geo} ${r.date}: ${err.message}`);
    }
  }
  console.log(`\nBack-filled ${done} of ${plan.runs.length} runs, ${mb(bytes)} added to OneDrive. Results were not changed.${skipped.length ? ` Skipped ${skipped.length}.` : ''}`);
  if (skipped.length) process.exitCode = 1;
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exit(1); }
}

module.exports = { planBackfill, backfillRun, mergeMedia };
