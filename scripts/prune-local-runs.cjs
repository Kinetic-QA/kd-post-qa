// Clears older run folders from this computer once they are safely in OneDrive
// (Reeve, 2026-12-08): Test Reports/ only keeps the newest 2 days of runs per
// brand + country, so Review, Triage and Earlier Runs still work for recent
// runs while older ones live in the shared OneDrive folder.
//
// An older day folder (Test Reports/<BRAND>/<GEO>/<date>/) is deleted ONLY when
// OneDrive already has that run: Data/<BRAND>/<date>/<GEO>/report.json. A day
// never uploaded to OneDrive is kept and listed, never uploaded behind your back.
// A loose "<date>.zip" next to a deleted day folder (an old archive of that same
// day) goes with it. Of the brand's combined multi-country reports
// (_blob-reports/<date>..., about 95 GB across brands on 2026-12-08) only the
// latest day is kept; an older one goes once OneDrive has that day's results
// (Data/<BRAND>/<date>/report.json, or any country's report.json for older uploads).
// Other "_" folders (such as _triage) are left alone.
//
// Usage:
//   node scripts/prune-local-runs.cjs --brand SC [--keep 2] [--dry-run]
//   node scripts/prune-local-runs.cjs --all [--dry-run]
//   options: --root "Test Reports"  --onedrive-dir <Data folder>
// Run by the GUI Upload button and "Done Today's test" after a successful
// upload, for that brand. The STAGING copy only ever reports (dry run).

const fs = require('fs');
const path = require('path');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EXCLUDE_BRANDS = new Set(['TESTORDER']);

function dirSize(p) {
  let n = 0;
  let st;
  try { st = fs.lstatSync(p); } catch { return 0; }
  if (!st.isDirectory()) return st.size;
  for (const name of fs.readdirSync(p)) n += dirSize(path.join(p, name));
  return n;
}

const gb = n => `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;

/**
 * Works out (and unless dryRun, does) the local clean-up.
 * @returns {{ removed: {brand:string,geo:string,date:string,paths:string[],bytes:number}[], notInOneDrive: string[], bytes: number, log: string[] }}
 */
function pruneLocalRuns({ root, oneDriveDir, brands = null, keep = 2, dryRun = false }) {
  if (!(keep >= 1)) throw new Error('keep must be at least 1');
  if (!oneDriveDir || !fs.existsSync(oneDriveDir)) throw new Error(`OneDrive folder not found (${oneDriveDir || 'not set'}), so nothing on this computer was cleared.`);
  const removed = [];
  const notInOneDrive = [];
  const failed = [];
  let bytes = 0;
  const brandList = brands ?? (fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('_') && !EXCLUDE_BRANDS.has(e.name)).map(e => e.name) : []);

  for (const brand of brandList) {
    const brandDir = path.join(root, brand);
    if (!fs.existsSync(brandDir)) continue;
    for (const geoEntry of fs.readdirSync(brandDir, { withFileTypes: true })) {
      if (!geoEntry.isDirectory() || geoEntry.name.startsWith('_')) continue;
      const geo = geoEntry.name;
      const geoDir = path.join(brandDir, geo);
      const dates = fs.readdirSync(geoDir, { withFileTypes: true })
        .filter(e => e.isDirectory() && DATE_RE.test(e.name)).map(e => e.name)
        .sort().reverse();
      for (const date of dates.slice(keep)) {
        if (!fs.existsSync(path.join(oneDriveDir, brand, date, geo, 'report.json'))) {
          notInOneDrive.push(`${brand} ${geo} ${date}`);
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

    // Combined multi-country reports (_blob-reports/<date>...): only the
    // brand's latest day is kept, the one the GUI links after a multi-country
    // run (Reeve, 2026-12-08). An older day's goes once OneDrive has that day's
    // combined report.json; otherwise it is kept and listed.
    const blobDir = path.join(brandDir, '_blob-reports');
    if (!fs.existsSync(blobDir)) continue;
    const byDate = new Map();
    for (const name of fs.readdirSync(blobDir)) {
      const m = name.match(/^(?:_merge-input-)?(\d{4}-\d{2}-\d{2})/);
      if (!m) continue;
      if (!byDate.has(m[1])) byDate.set(m[1], []);
      byDate.get(m[1]).push(path.join(blobDir, name));
    }
    const latest = [...byDate.keys()].sort().pop();
    for (const [date, paths] of byDate) {
      if (date === latest) continue;
      // The day counts as in OneDrive when its combined report.json is there
      // or, for runs uploaded before 2026-12-04, any country's report.json.
      const oneDriveDay = path.join(oneDriveDir, brand, date);
      const dayInOneDrive = fs.existsSync(path.join(oneDriveDay, 'report.json')) ||
        (fs.existsSync(oneDriveDay) && fs.readdirSync(oneDriveDay).some(g => fs.existsSync(path.join(oneDriveDay, g, 'report.json'))));
      if (!dayInOneDrive) {
        notInOneDrive.push(`${brand} combined report ${date}`);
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
  for (const f of failed) log.push(`Could not clear ${f}`);
  log.push(`This computer: ${verb} ${removed.length} older folder(s), ${gb(bytes)}. The newest ${keep} days per brand + country stay for Review and Earlier Runs.`);
  return { removed, notInOneDrive, failed, bytes, log };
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
    console.error('Usage: node scripts/prune-local-runs.cjs --brand SC | --all [--keep 2] [--dry-run] [--root "Test Reports"] [--onedrive-dir <Data folder>]');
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
      keep: Number(get('keep') || 2),
      dryRun,
    });
    if (staging) console.log('STAGING: report only, nothing on this computer was cleared.');
    for (const line of log) console.log(line);
    if (failed.length) process.exitCode = 1;
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
