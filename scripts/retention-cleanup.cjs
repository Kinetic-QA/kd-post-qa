// Retention clean-up for the shared OneDrive results folder (PLAN.md,
// "Retention, agreed", 2026-12-04).
//
// Layout: Data/<BRAND>/<date>/<GEO>/<HH-MM-SS>/  (one folder per run, since
// 2026-12-10), and runs uploaded before that straight in Data/<BRAND>/<date>/<GEO>/.
//
// A run keeps its screenshots, GIFs, WebPs and recordings while ANY of these is true:
//   - it is one of the newest 3 runs for its brand + country, whatever its age;
//   - it is 90 days old or newer;
//   - it is pinned as a release baseline: its folder holds keep.txt (or the
//     older ".keep"), see helpers/run-pin.cjs.
// Otherwise its media is deleted, and its report.json stops naming those files
// and says when they went ("mediaCleared": "YYYY-MM-DD"), so the results page can
// say so instead of showing broken pictures. Every result stays in report.json;
// data.json, the pin files and every other non-media file are never touched.
//
// Default is a DRY RUN: it only lists what would go. Add --apply to delete.
//
//   node scripts/retention-cleanup.cjs              dry run against ONEDRIVE_QA_DIR
//   node scripts/retention-cleanup.cjs --apply      really delete
//   options: --dir <Data folder>  --today YYYY-MM-DD  --keep-last 3  --keep-days 90
//
// The STAGING copy never deletes from the shared folder: without --dir it uses
// its own throwaway temp folder, and --apply is refused for any folder outside
// the system temp folder. A dry run against the real folder is allowed.

const fs = require('fs');
const os = require('os');
const path = require('path');

const { readPin } = require('../helpers/run-pin.cjs');
const { RUN_FOLDER_RE, runDirsIn, runIdOfReport } = require('../helpers/run-id.cjs');

const PIN_FILE = 'keep.txt';
const MEDIA_EXT = new Set(['.png', '.gif', '.webp', '.webm', '.jpg', '.jpeg']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const dirsIn = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);

function mediaFiles(dir, { skipRunFolders = false } = {}) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && skipRunFolders && RUN_FOLDER_RE.test(e.name)) continue;
    if (e.isDirectory()) out.push(...mediaFiles(p));
    else if (e.isFile() && MEDIA_EXT.has(path.extname(e.name).toLowerCase())) out.push({ path: p, bytes: fs.statSync(p).size });
  }
  return out;
}

// Whole days from a YYYY-MM-DD folder name to `today` (also YYYY-MM-DD).
function ageInDays(date, today) {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY_MS);
}

/**
 * Works out what the clean-up would do. Reads only, deletes nothing.
 * @returns {{ runs: Array<{brand:string,date:string,geo:string,run:string|null,startedAt:string,dir:string,age:number,keepReasons:string[],media:{path:string,bytes:number}[]}>, ignored: string[] }}
 */
function planRetention(dataDir, { today, keepLast = 3, keepDays = 90 } = {}) {
  if (!today || !DATE_RE.test(today)) throw new Error(`"today" must be a YYYY-MM-DD date, got: ${today}`);
  const runs = [];
  const ignored = [];
  for (const brand of dirsIn(dataDir)) {
    if (brand.startsWith('_') || brand.startsWith('.')) { ignored.push(brand); continue; }
    const brandDir = path.join(dataDir, brand);
    for (const date of dirsIn(brandDir)) {
      if (!DATE_RE.test(date)) { ignored.push(`${brand}/${date}`); continue; }
      for (const geo of dirsIn(path.join(brandDir, date))) {
        if (geo.startsWith('_') || geo.startsWith('.')) { ignored.push(`${brand}/${date}/${geo}`); continue; }
        const geoDir = path.join(brandDir, date, geo);
        // One run per run folder (since 2026-12-10), plus the run stored the old
        // way straight in the country folder. A country folder with neither is
        // looked at as one run, as before.
        const found = runDirsIn(geoDir);
        const list = found.length ? found : [{ dir: geoDir, folder: null }];
        for (const r of list) {
          // When it started, to order runs of the same day: the folder name, or
          // for an old-way run the run name in its report.
          let startedAt = r.folder || '';
          if (!r.folder) {
            try { startedAt = String(runIdOfReport(JSON.parse(fs.readFileSync(path.join(r.dir, 'report.json'), 'utf8'))) || '').replace(/^run-/, ''); } catch { startedAt = ''; }
          }
          runs.push({ brand, date, geo, run: r.folder, startedAt, dir: r.dir, age: ageInDays(date, today), keepReasons: [], media: [] });
        }
      }
    }
  }

  // Newest N per brand + country.
  const groups = new Map();
  for (const r of runs) {
    const key = `${r.brand}/${r.geo}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const newestFirst = (a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt);
  for (const list of groups.values()) {
    list.sort(newestFirst);
    list.slice(0, keepLast).forEach((r, i) => r.keepReasons.push(`newest ${i + 1} of ${list.length} for ${r.brand} ${r.geo}`));
  }
  for (const r of runs) {
    if (r.age <= keepDays) r.keepReasons.push(`${r.age} days old`);
    const pin = readPin(r.dir);
    if (pin) {
      const label = pin.label;
      r.keepReasons.push(`pinned${label ? `: ${label}` : ''}`);
    }
    // The old-way run's media sits beside the newer runs' folders: those are not its own.
    if (r.keepReasons.length === 0) r.media = mediaFiles(r.dir, { skipRunFolders: r.run === null });
  }
  runs.sort((a, b) => a.brand.localeCompare(b.brand) || a.geo.localeCompare(b.geo) || newestFirst(a, b));
  return { runs, ignored };
}

const MEDIA_FIELDS = ['shot', 'shots', 'video', 'anim', 'gif'];
const rowsOf = report => (report.specs ?? []).flatMap(s => s.tests ?? []);

// The day's combined report (Data/<BRAND>/<date>/report.json) names the same
// files with the run's folder in front ("ES/18-44-07/shot-1.png"). Takes out
// the given fields for this run's rows only (or just the named files);
// other countries and runs stay.
function dropFromDayReport(run, fields, onlyNames = null) {
  const dayReport = path.join(path.dirname(run.run ? path.dirname(run.dir) : run.dir), 'report.json');
  if (!fs.existsSync(dayReport)) return;
  const folder = run.run ? `${run.geo}/${run.run}` : run.geo;
  const isThisRun = v => typeof v === 'string' && path.posix.dirname(v) === folder && (!onlyNames || onlyNames.has(path.posix.basename(v)));
  const report = JSON.parse(fs.readFileSync(dayReport, 'utf8'));
  let changed = false;
  for (const t of rowsOf(report)) {
    for (const f of fields) {
      if (Array.isArray(t[f]) ? t[f].some(isThisRun) : isThisRun(t[f])) { delete t[f]; changed = true; }
    }
  }
  if (changed) fs.writeFileSync(dayReport, JSON.stringify(report));
}

// Makes a run's report.json (and its day's combined one) stop naming media that
// is about to go, and records the date. A second go keeps the first date.
function markMediaCleared(run, today) {
  const reportPath = path.join(run.dir, 'report.json');
  if (!fs.existsSync(reportPath)) return;
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  dropFromDayReport(run, MEDIA_FIELDS);
  for (const t of rowsOf(report)) for (const f of MEDIA_FIELDS) delete t[f];
  report.mediaCleared = report.mediaCleared || today;
  fs.writeFileSync(reportPath, JSON.stringify(report));
}

// Deletes the media listed in a plan. Returns what it freed. The report is
// updated first: if that fails, that run's files are left alone and listed.
function applyRetention(plan, { today = localToday() } = {}) {
  let files = 0, bytes = 0;
  const failed = [];
  for (const r of plan.runs) {
    if (r.media.length === 0) continue;
    try {
      markMediaCleared(r, today);
    } catch (err) {
      failed.push(`${r.dir}: its report could not be updated, so nothing was deleted (${err.message})`);
      continue;
    }
    for (const m of r.media) {
      try {
        fs.rmSync(m.path, { force: true });
        files++; bytes += m.bytes;
      } catch (err) {
        failed.push(`${m.path}: ${err.message}`);
      }
    }
  }
  return { files, bytes, failed };
}

const mb = n => `${(n / 1024 / 1024).toFixed(1)} MB`;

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

  const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const apply = argv.includes('--apply');
  const today = arg('--today') || localToday();
  const keepLast = Number(arg('--keep-last') || 3);
  const keepDays = Number(arg('--keep-days') || 90);
  if (!(keepLast >= 1) || !(keepDays >= 1)) throw new Error('--keep-last and --keep-days must be at least 1.');

  let dataDir = arg('--dir');
  if (!dataDir) {
    if (isStaging()) dataDir = path.join(os.tmpdir(), 'qa-onedrive-staging', 'Data');
    else {
      dataDir = process.env.ONEDRIVE_QA_DIR;
      if (!dataDir) throw new Error('ONEDRIVE_QA_DIR is not set in .env, so there is no OneDrive folder to clean. Nothing was deleted.');
    }
  }
  if (!fs.existsSync(dataDir)) throw new Error(`Folder not found: ${dataDir}. Nothing was deleted.`);
  if (apply && isStaging() && !isInside(dataDir, os.tmpdir())) {
    throw new Error(`STAGING never deletes from a real folder (${dataDir}). Run without --apply for a dry run, or use the live copy. Nothing was deleted.`);
  }

  const plan = planRetention(dataDir, { today, keepLast, keepDays });
  const sweep = plan.runs.filter(r => r.media.length > 0);
  const sweepBytes = sweep.reduce((n, r) => n + r.media.reduce((m, f) => m + f.bytes, 0), 0);

  console.log(`${apply ? 'CLEAN-UP' : 'DRY RUN (nothing deleted)'}: ${dataDir}`);
  console.log(`Rule: keep the newest ${keepLast} runs per brand + country, anything ${keepDays} days old or newer (today ${today}), and anything with a ${PIN_FILE} pin.`);
  console.log('');
  for (const r of plan.runs) {
    const name = `${r.brand} ${r.geo} ${r.date}${r.run ? ` ${r.run}` : ''}`.padEnd(33);
    if (r.keepReasons.length) console.log(`  keep    ${name} ${r.keepReasons.join('; ')}`);
    else if (r.media.length === 0) console.log(`  done    ${name} no media left (report.json only)`);
    else console.log(`  ${apply ? 'remove' : 'would remove'}  ${name} ${r.media.length} media files, ${mb(r.media.reduce((m, f) => m + f.bytes, 0))} (results stay)`);
  }
  if (plan.ignored.length) console.log(`\nNot looked at (not a brand/date/country folder): ${plan.ignored.join(', ')}`);
  const kept = plan.runs.filter(r => r.keepReasons.length).length;
  console.log(`\n${plan.runs.length} runs: ${kept} kept in full, ${plan.runs.length - kept - sweep.length} already media-free, ${sweep.length} to clean, ${sweep.reduce((n, r) => n + r.media.length, 0)} media files, ${mb(sweepBytes)}.`);

  if (!apply) {
    if (sweep.length) console.log('Dry run only. Add --apply to delete these files.');
    return;
  }
  const done = applyRetention(plan, { today });
  console.log(`Deleted ${done.files} media files, freed ${mb(done.bytes)}. Every result stays; each cleaned run's report.json now says when its media was cleared.`);
  if (done.failed.length) {
    console.log(`Could not delete ${done.failed.length} files:\n  ${done.failed.join('\n  ')}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exit(1); }
}

module.exports = { planRetention, applyRetention, dropFromDayReport, ageInDays, MEDIA_EXT };
