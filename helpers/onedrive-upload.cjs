// Uploads a brand + date's results to the shared OneDrive folder the QA
// Automated Regression page reads (PLAN.md, 2026-12-01 and 2026-12-04 entries).
// It runs alongside the Netlify upload, which stays unchanged for now.
//
// For each GEO it writes into Data/<BRAND>/<date>/<GEO>/:
//   report.json, every screenshot, every recording (.webm) and a GIF of each.
// No traces. Then:
//   Data/<BRAND>/<date>/report.json  - every GEO of that date in one file (geo "all")
//   Data/data.json                   - copy of dashboard/public/data.json (fixed path)
//
// Order matters, so a failure never leaves a half-written folder:
//   1. every GEO's files are built in a local temporary folder first;
//   2. only when all of them built, each GEO folder in OneDrive is cleared
//      (keeping a ".keep" pin file) and the new files copied in. Clearing
//      first stops files from an older upload of the same run, under other
//      names, being left behind with nothing pointing at them.
//
// Where: ONEDRIVE_QA_DIR in .env (the synced "QA Automated Regression\Data"
// folder; it differs per computer). The STAGING copy never writes there: it
// writes to a throwaway folder in the system temp folder and says where.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { portForKey } = require('./report-port.cjs');
const { isStaging, ROOT } = require('./staging.cjs');
const { buildRun, combine } = require('../scripts/build-report-data.cjs');

const PIN_FILE = '.keep';

function oneDriveDataDir() {
  if (isStaging()) {
    const dir = path.join(os.tmpdir(), 'qa-onedrive-staging', 'Data');
    fs.mkdirSync(dir, { recursive: true });
    return { dir, staging: true };
  }
  const dir = process.env.ONEDRIVE_QA_DIR;
  if (!dir) {
    throw new Error('ONEDRIVE_QA_DIR is not set in .env. Add the path of the synced "QA Automated Regression\\Data" folder on this computer. Nothing was uploaded to OneDrive.');
  }
  if (!fs.existsSync(dir)) {
    throw new Error(`The OneDrive folder in ONEDRIVE_QA_DIR does not exist on this computer: ${dir}. Is OneDrive syncing? Nothing was uploaded to OneDrive.`);
  }
  return { dir, staging: false };
}

// The run-<time> folder holding a GEO's results for this date. When the GUI
// pins an exact report-<port> folder, the matching run is the one whose port
// (worked out the same way playwright.config.ts does) is that number — never
// "the newest one", which could be a later re-run. Without a pin (the
// "Done Today's test" command) the newest run with results is used, the same
// rule its Netlify upload follows.
function findRunFolder(reportsRoot, brand, geo, date, pinnedReportFolder) {
  const dayDir = path.join(reportsRoot, brand, geo, date);
  if (!fs.existsSync(dayDir)) throw new Error(`No ${brand} ${geo} results for ${date} on this computer.`);
  const runs = fs.readdirSync(dayDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && /^run-/.test(e.name) && fs.existsSync(path.join(dayDir, e.name, 'test-results', 'results.json')))
    .map(e => e.name);
  if (runs.length === 0) throw new Error(`${brand} ${geo} ${date} has no finished run with results to upload.`);

  if (pinnedReportFolder) {
    const port = Number(String(pinnedReportFolder).replace(/^report-/, ''));
    const matches = runs.filter(r => portForKey(`${brand}-${geo}-${date}-${r.slice('run-'.length)}`) === port);
    if (matches.length === 1) return path.join(dayDir, matches[0]);
    throw new Error(matches.length === 0
      ? `Could not find the results that belong to ${geo}'s report (${pinnedReportFolder}). Nothing was uploaded to OneDrive.`
      : `${geo}'s report (${pinnedReportFolder}) matches more than one run on ${date}, so it is not clear which to upload. Nothing was uploaded to OneDrive.`);
  }
  const newest = runs
    .map(r => ({ r, t: fs.statSync(path.join(dayDir, r)).mtimeMs }))
    .sort((a, b) => b.t - a.t)[0].r;
  return path.join(dayDir, newest);
}

// GEOs with a folder for this date, split into those with a finished run
// (results.json) and those without (e.g. a run stopped at the site check).
function geosForDate(reportsRoot, brand, date) {
  const brandDir = path.join(reportsRoot, brand);
  if (!fs.existsSync(brandDir)) return { ready: [], notReady: [] };
  const withDate = fs.readdirSync(brandDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('_') && fs.existsSync(path.join(brandDir, e.name, date)))
    .map(e => e.name);
  const hasResults = geo => fs.readdirSync(path.join(brandDir, geo, date), { withFileTypes: true })
    .some(e => e.isDirectory() && /^run-/.test(e.name) && fs.existsSync(path.join(brandDir, geo, date, e.name, 'test-results', 'results.json')));
  return { ready: withDate.filter(hasResults), notReady: withDate.filter(g => !hasResults(g)) };
}

// Empties a GEO folder but keeps its ".keep" pin (a pinned release baseline).
function clearKeepingPin(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (name === PIN_FILE) continue;
    fs.rmSync(path.join(dir, name), { recursive: true, force: true });
  }
}

/**
 * @param {object} opts
 * @param {string} opts.brand
 * @param {string} opts.date              YYYY-MM-DD
 * @param {Record<string,string>|null} [opts.reportFolders]  GEO -> pinned report-<port> folder (GUI)
 * @param {string} [opts.reportsRoot]     defaults to <repo>/Test Reports
 * @returns {{ log: string[], destination: string, staging: boolean }}
 */
function uploadToOneDrive({ brand, date, reportFolders = null, reportsRoot = path.join(ROOT, 'Test Reports') }) {
  const { dir: dataDir, staging } = oneDriveDataDir();
  const log = [];
  let geos;
  if (reportFolders) {
    // Pinned (GUI): exactly the GEOs of the reviewed run; a missing one is an error.
    geos = Object.keys(reportFolders);
  } else {
    // Unpinned ("Done Today's test"): upload what finished, say what didn't.
    const { ready, notReady } = geosForDate(reportsRoot, brand, date);
    geos = ready;
    if (notReady.length) log.push(`Skipped ${notReady.join(', ')}: no finished run with results for ${date}.`);
  }
  if (geos.length === 0) throw new Error(`No finished ${brand} runs found for ${date}. Nothing was uploaded to OneDrive.`);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-onedrive-build-'));
  try {
    // 1. Build every GEO locally first.
    for (const geo of geos) {
      const runDir = findRunFolder(reportsRoot, brand, geo, date, reportFolders ? reportFolders[geo] : null);
      const built = buildRun(path.join(runDir, 'test-results', 'results.json'), {
        out: path.join(work, geo), brand, geo, date, run: path.basename(runDir),
      });
      log.push(...built.log.filter(l => !l.startsWith('report.json')));
    }

    // 2. Replace each GEO folder in OneDrive with the new files.
    const dayDir = path.join(dataDir, brand, date);
    for (const geo of geos) {
      const dest = path.join(dayDir, geo);
      fs.mkdirSync(dest, { recursive: true });
      clearKeepingPin(dest);
      fs.cpSync(path.join(work, geo), dest, { recursive: true });
    }

    // 3. The whole day in one file, from every GEO folder now in OneDrive
    //    (including GEOs uploaded earlier for the same date).
    const dayReports = fs.readdirSync(dayDir, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(e => path.join(dayDir, e.name, 'report.json'))
      .filter(p => fs.existsSync(p));
    log.push(combine(path.join(dayDir, 'report.json'), dayReports));

    // 4. The merged results the page reads, always at the same path.
    const dataJson = path.join(ROOT, 'dashboard', 'public', 'data.json');
    if (fs.existsSync(dataJson)) {
      fs.copyFileSync(dataJson, path.join(dataDir, 'data.json'));
      log.push('data.json updated');
    } else {
      log.push('WARNING: dashboard/public/data.json not found, so Data/data.json was not updated');
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }

  const destination = path.join(dataDir, brand, date);
  if (!staging) log.push(markOnlineOnly([destination, path.join(dataDir, 'data.json')]));
  log.push(staging
    ? `STAGING: written to a throwaway folder, NOT the shared OneDrive folder: ${destination}`
    : `Uploaded to OneDrive: ${destination} (OneDrive finishes sending it to the cloud in the background)`);
  return { log, destination, staging };
}

// Marks what was just uploaded as "online-only" (Windows OneDrive Files
// On-Demand: unpinned). The OneDrive app uploads the files, then removes the
// copy from this computer by itself, so nobody has to click "Free up space".
// Same as `attrib +U -P`. Never fails the upload: at worst the files stay on
// this computer as well, which is how OneDrive normally behaves.
function markOnlineOnly(targets) {
  if (process.platform !== 'win32') return 'Files kept on this computer too (online-only is a Windows OneDrive setting).';
  for (const target of targets) {
    if (!fs.existsSync(target)) continue;
    const isDir = fs.statSync(target).isDirectory();
    const runs = [['+U', '-P', target]];
    if (isDir) runs.push(['+U', '-P', path.join(target, '*'), '/S', '/D']);
    for (const args of runs) {
      const r = spawnSync('attrib', args, { stdio: 'ignore', windowsHide: true });
      if (r.status !== 0) return 'Note: could not mark the upload as online-only, so a copy also stays on this computer.';
    }
  }
  return 'Marked online-only: OneDrive removes the copy from this computer once it has finished uploading.';
}

module.exports = { uploadToOneDrive, findRunFolder, markOnlineOnly };

// Command line, so the GUI can run it as a separate process (it takes minutes
// per GEO and would otherwise freeze the GUI):
//   node helpers/onedrive-upload.cjs --brand MC --date 2026-11-23
//   PINNED_REPORT_FOLDERS='{"ES":"report-9371"}' pins exact runs, as for Netlify.
// Prints one line per step; exit code 1 when nothing (or not everything) was uploaded.
if (require.main === module) {
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const argv = process.argv.slice(2);
  const get = k => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  try {
    const pinned = process.env.PINNED_REPORT_FOLDERS ? JSON.parse(process.env.PINNED_REPORT_FOLDERS) : null;
    const { log } = uploadToOneDrive({ brand: get('brand'), date: get('date'), reportFolders: pinned });
    for (const line of log) console.log(line);
  } catch (err) {
    console.log(`OneDrive upload did not finish: ${err.message}`);
    process.exit(1);
  }
}
