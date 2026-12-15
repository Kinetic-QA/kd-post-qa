// Clears older run folders from this computer once they are safely in OneDrive
// (Reeve, 2026-12-08): Test Reports/ keeps the newest 3 runs per brand + country
// (the same 3 the OneDrive retention rule keeps, PLAN.md), so Review, Triage and
// Earlier Runs still work for recent runs while older ones live in OneDrive.
//
// An older day folder (Test Reports/<BRAND>/<GEO>/<date>/) is deleted ONLY when
// it is safe to:
//   - OneDrive has a run of that day: Data/<BRAND>/<date>/<GEO>/<HH-MM-SS>/report.json
//     (since 2026-12-10) or Data/<BRAND>/<date>/<GEO>/report.json (before). A day never
//     uploaded is kept and listed, never uploaded behind your back. (Uploads
//     send every finished run of the day since 2026-12-10.)
//   - and this computer is not the only copy of its screenshots and recordings:
//     when the OneDrive retention rule means to keep the run's media (among the
//     newest 3 for its brand + country in OneDrive, or 90 days old or newer, or
//     pinned with keep.txt / .keep in OneDrive) but OneDrive has no
//     .webp/.gif/.webm for it, the local folder is kept. Runs migrated before
//     November 2026 went to OneDrive as results only (Cowork, PLAN.md 2026-12-08),
//     so for brands run once (I36, LMS, LP, PSC, PSL, SG, ZI) the local folder is
//     the only visual record.
// A loose "<date>.zip" next to a deleted day folder (an old archive of that same
// day) goes with it. Old combined multi-country reports (_blob-reports/<date>...,
// no longer made since 2026-12-09) go once OneDrive has that day's results and
// none of that day's countries is a run whose only screenshots and recordings
// are on this computer and whose own run folder is not staying here.
// The brand's Excel workbooks (combined-reports/<BRAND>-<date>-HH-MM-SS.xlsx)
// follow the run folders: the newest `keep` dates stay, an older one goes once
// OneDrive has the same file in "Excel Reports/<date>/" (helpers/onedrive-excel.cjs).
// Other "_" folders (such as _triage) are left alone.
//
// Usage:
//   node scripts/prune-local-runs.cjs --brand SC [--keep 3] [--dry-run]
//   node scripts/prune-local-runs.cjs --all [--dry-run]
//   options: --root "Test Reports"  --onedrive-dir <Data folder>  --today YYYY-MM-DD
// Run by the GUI Upload button and "Done Today's test" after a successful
// upload, for that brand. The STAGING copy only ever reports (dry run).

const fs = require('fs');
const path = require('path');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EXCLUDE_BRANDS = new Set(['TESTORDER']);
const RECORDING_EXT = /\.(webp|gif|webm)$/i;
const { readPin } = require('../helpers/run-pin.cjs');
const { runDirsIn } = require('../helpers/run-id.cjs');
const { ageInDays } = require('./retention-cleanup.cjs');
const { excelInOneDrive } = require('../helpers/onedrive-excel.cjs');

// OneDrive's retention rule (scripts/retention-cleanup.cjs) keeps the media of
// the newest 3 runs per brand + country, of anything 90 days old or newer, and
// of pinned runs.
const ONEDRIVE_KEEP_LAST = 3;
const ONEDRIVE_KEEP_DAYS = 90;

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dirSize(p) {
  let n = 0;
  let st;
  try { st = fs.lstatSync(p); } catch { return 0; }
  if (!st.isDirectory()) return st.size;
  for (const name of fs.readdirSync(p)) n += dirSize(path.join(p, name));
  return n;
}

const gb = n => `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;

function hasRecordings(dir) {
  if (!fs.existsSync(dir)) return false;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isFile() && RECORDING_EXT.test(e.name)) return true;
    if (e.isDirectory() && hasRecordings(path.join(dir, e.name))) return true;
  }
  return false;
}

/**
 * Works out (and unless dryRun, does) the local clean-up.
 * @returns {{ removed: {brand:string,geo:string,date:string,paths:string[],bytes:number}[], notInOneDrive: string[], onlyMediaCopy: string[], failed: string[], bytes: number, log: string[] }}
 */
function pruneLocalRuns({ root, oneDriveDir, brands = null, keep = 3, dryRun = false, today = localToday(), combinedDir = path.join(path.dirname(root), 'combined-reports') }) {
  if (!(keep >= 1)) throw new Error('keep must be at least 1');
  if (!oneDriveDir || !fs.existsSync(oneDriveDir)) throw new Error(`OneDrive folder not found (${oneDriveDir || 'not set'}), so nothing on this computer was cleared.`);
  const removed = [];
  const notInOneDrive = [];
  const onlyMediaCopy = [];
  const failed = [];
  let bytes = 0;
  const brandList = brands ?? (fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('_') && !EXCLUDE_BRANDS.has(e.name)).map(e => e.name) : []);

  for (const brand of brandList) {
    const brandDir = path.join(root, brand);
    if (!fs.existsSync(brandDir)) continue;

    // OneDrive's view of this brand: which runs exist, and which are among the
    // newest 3 per country (the ones whose media the retention rule keeps).
    const oneDriveBrand = path.join(oneDriveDir, brand);
    const oneDriveDates = fs.existsSync(oneDriveBrand)
      ? fs.readdirSync(oneDriveBrand, { withFileTypes: true }).filter(e => e.isDirectory() && DATE_RE.test(e.name)).map(e => e.name).sort().reverse()
      : [];
    // A run of that day is in OneDrive: in its own run folder (since
    // 2026-12-10) or straight in the country folder (before).
    const runsInOneDrive = (date, geo) => runDirsIn(path.join(oneDriveBrand, date, geo));
    const inOneDrive = (date, geo) => runsInOneDrive(date, geo).length > 0;
    const newestInOneDrive = geo => oneDriveDates.filter(d => inOneDrive(d, geo)).slice(0, ONEDRIVE_KEEP_LAST);
    // The OneDrive retention rule keeps a run's media while it is among the
    // newest 3 for its brand + country, OR 90 days old or newer, OR pinned
    // (keep.txt / .keep in its OneDrive folder) — scripts/retention-cleanup.cjs.
    const mediaIsKept = (date, geo) =>
      newestInOneDrive(geo).includes(date) ||
      ageInDays(date, today) <= ONEDRIVE_KEEP_DAYS ||
      [path.join(oneDriveBrand, date, geo), ...runsInOneDrive(date, geo).map(r => r.dir)].some(d => readPin(d) !== null);
    // This computer holds the only screenshots and recordings of a run that rule keeps.
    const isOnlyMediaCopy = (date, geo) =>
      mediaIsKept(date, geo) && !hasRecordings(path.join(oneDriveBrand, date, geo));

    for (const geoEntry of fs.readdirSync(brandDir, { withFileTypes: true })) {
      if (!geoEntry.isDirectory() || geoEntry.name.startsWith('_')) continue;
      const geo = geoEntry.name;
      const geoDir = path.join(brandDir, geo);
      const dates = fs.readdirSync(geoDir, { withFileTypes: true })
        .filter(e => e.isDirectory() && DATE_RE.test(e.name)).map(e => e.name)
        .sort().reverse();
      for (const date of dates.slice(keep)) {
        if (!inOneDrive(date, geo)) {
          notInOneDrive.push(`${brand} ${geo} ${date}`);
          continue;
        }
        if (isOnlyMediaCopy(date, geo)) {
          onlyMediaCopy.push(`${brand} ${geo} ${date}`);
          continue;
        }
        const paths = [path.join(geoDir, date)];
        const zip = path.join(geoDir, `${date}.zip`);
        if (fs.existsSync(zip)) paths.push(zip);
        const size = paths.reduce((n, p) => n + dirSize(p), 0);
        if (!dryRun) {
          try {
            for (const p of paths) fs.rmSync(p, { recursive: true, force: true });
          } catch (err) {
            failed.push(`${brand} ${geo} ${date}: ${err.message}`);
            continue;
          }
        }
        removed.push({ brand, geo, date, paths, bytes: size });
        bytes += size;
      }
    }

    // Excel workbooks of this brand: the newest `keep` dates stay for the GUI.
    const bookRe = new RegExp(`^${brand}-(\\d{4}-\\d{2}-\\d{2})-\\d{2}-\\d{2}-\\d{2}\\.xlsx$`, 'i');
    const books = fs.existsSync(combinedDir)
      ? fs.readdirSync(combinedDir).map(n => ({ n, m: n.match(bookRe) })).filter(b => b.m)
      : [];
    const bookDates = [...new Set(books.map(b => b.m[1]))].sort().reverse();
    for (const { n, m } of books) {
      if (bookDates.indexOf(m[1]) < keep) continue;
      const file = path.join(combinedDir, n);
      if (!excelInOneDrive(file, oneDriveDir)) {
        notInOneDrive.push(`${brand} workbook ${n}`);
        continue;
      }
      const size = dirSize(file);
      if (!dryRun) {
        try {
          fs.rmSync(file, { force: true });
        } catch (err) {
          failed.push(`${brand} workbook ${n}: ${err.message}`);
          continue;
        }
      }
      removed.push({ brand, geo: 'workbook', date: n, paths: [file], bytes: size });
      bytes += size;
    }

    // Old combined multi-country reports (_blob-reports/<date>...), no longer
    // made since 2026-12-09: a day's goes once OneDrive has that day's
    // results, unless one of its countries is a run whose only screenshots and
    // recordings are on this computer (the combined report holds copies too).
    const blobDir = path.join(brandDir, '_blob-reports');
    if (!fs.existsSync(blobDir)) continue;
    const byDate = new Map();
    for (const name of fs.readdirSync(blobDir)) {
      const m = name.match(/^(?:_merge-input-)?(\d{4}-\d{2}-\d{2})/);
      if (!m) continue;
      if (!byDate.has(m[1])) byDate.set(m[1], []);
      byDate.get(m[1]).push(path.join(blobDir, name));
    }
    for (const [date, paths] of byDate) {
      // The day counts as in OneDrive when its combined report.json is there
      // or, for runs uploaded before 2026-12-04, any country's report.json.
      const oneDriveDay = path.join(oneDriveBrand, date);
      const geosThatDay = fs.existsSync(oneDriveDay)
        ? fs.readdirSync(oneDriveDay, { withFileTypes: true }).filter(e => e.isDirectory() && inOneDrive(date, e.name)).map(e => e.name)
        : [];
      const dayInOneDrive = fs.existsSync(path.join(oneDriveDay, 'report.json')) || geosThatDay.length > 0;
      if (!dayInOneDrive) {
        notInOneDrive.push(`${brand} combined report ${date}`);
        continue;
      }
      // Needed only while it would be the last copy: a country whose media is
      // nowhere in OneDrive AND whose own run folder is not staying on this
      // computer (that folder holds the same screenshots and recordings).
      const goneHere = new Set(removed.filter(r => r.brand === brand).map(r => `${r.geo}/${r.date}`));
      const runFolderStays = geo => fs.existsSync(path.join(brandDir, geo, date)) && !goneHere.has(`${geo}/${date}`);
      if (geosThatDay.some(geo => isOnlyMediaCopy(date, geo) && !runFolderStays(geo))) {
        onlyMediaCopy.push(`${brand} combined report ${date}`);
        continue;
      }
      const size = paths.reduce((n, p) => n + dirSize(p), 0);
      if (!dryRun) {
        try {
          for (const p of paths) fs.rmSync(p, { recursive: true, force: true });
        } catch (err) {
          failed.push(`${brand} combined report ${date}: ${err.message}`);
          continue;
        }
      }
      removed.push({ brand, geo: 'combined report', date, paths, bytes: size });
      bytes += size;
    }
  }

  const verb = dryRun ? 'would clear' : 'cleared';
  const log = removed.map(r => `${brand4(r)}: ${verb} from this computer, ${gb(r.bytes)} (it is in OneDrive)`);
  if (notInOneDrive.length) log.push(`Kept on this computer, not in OneDrive yet: ${notInOneDrive.join(', ')}`);
  if (onlyMediaCopy.length) log.push(`Kept on this computer, the only copy of their screenshots and recordings (OneDrive has their results only): ${onlyMediaCopy.join(', ')}`);
  for (const f of failed) log.push(`Could not clear ${f}`);
  log.push(`This computer: ${verb} ${removed.length} older folder(s), ${gb(bytes)}. The newest ${keep} runs per brand + country stay for Review and Earlier Runs.`);
  return { removed, notInOneDrive, onlyMediaCopy, failed, bytes, log };
}

const brand4 = r => `${r.brand} ${r.geo} ${r.date}`;

module.exports = { pruneLocalRuns };

if (require.main === module) {
  const ROOT = path.join(__dirname, '..');
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const { isStaging } = require('../helpers/staging.cjs');
  const argv = process.argv.slice(2);
  const get = k => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  const brand = get('brand');
  if (!brand && !argv.includes('--all')) {
    console.error('Usage: node scripts/prune-local-runs.cjs --brand SC | --all [--keep 3] [--dry-run] [--root "Test Reports"] [--onedrive-dir <Data folder>]');
    process.exit(1);
  }
  if (brand && !/^[A-Za-z0-9]+$/.test(brand)) { console.error(`Invalid brand: ${brand}`); process.exit(1); }
  const staging = isStaging();
  const dryRun = argv.includes('--dry-run') || staging;
  try {
    const { log, failed } = pruneLocalRuns({
      root: get('root') ? path.resolve(get('root')) : path.join(ROOT, 'Test Reports'),
      oneDriveDir: get('onedrive-dir') || require('../helpers/onedrive-upload.cjs').oneDriveDataDir().dir,
      brands: brand ? [brand] : null,
      keep: Number(get('keep') || 3),
      dryRun,
      ...(get('today') ? { today: get('today') } : {}),
    });
    if (staging) console.log('STAGING: report only, nothing on this computer was cleared.');
    for (const line of log) console.log(line);
    if (failed.length) process.exitCode = 1;
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
