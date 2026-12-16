// Uploads a brand + date's results to the shared OneDrive folder the QA
// Automated Regression page reads (PLAN.md, 2026-12-01, 2026-12-04 and
// 2026-12-10 entries).
//
// Every run gets its own folder (2026-12-10), named after its run-HH-MM-SS
// folder on this computer:
//   Data/<BRAND>/<date>/<GEO>/<HH-MM-SS>/  report.json, every screenshot, every
//                                          recording (.webm) and an animated WebP of each.
// No traces. So a second run of the same country on the same day no longer
// writes over the first (4 Dec SC ES: the 18:44 re-run replaced the 18:20 run).
// Runs uploaded before this change sit directly in Data/<BRAND>/<date>/<GEO>/
// and stay there; uploading that same run again rewrites it in place.
// Then:
//   Data/<BRAND>/<date>/report.json  - the day in one file (geo "all"): the
//                                      newest run of each GEO
//   Data/data.json                   - copy of dashboard/public/data.json (fixed path)
//   Data/history.json                - copy of dashboard/public/history.json: every run, so the
//                                      next upload from any computer builds on it
//   Excel Reports/<date>/<workbook>.xlsx - the run's Excel workbook(s), beside Data/
//                                      (helpers/onedrive-excel.cjs)
//
// Which runs: the GUI's Upload sends exactly the run that was reviewed for each
// GEO (re-uploaded even if it is already there). "Done Today's test" sends
// every finished run of the day that OneDrive does not have yet.
//
// Order matters, so a failure never leaves a half-written folder:
//   1. every run's files are built in a local temporary folder first;
//   2. only when all of them built, each run's folder in OneDrive is cleared
//      (keeping a keep.txt / ".keep" pin file and other runs' folders) and the
//      new files copied in. Clearing first stops files from an older upload of
//      the same run, under other names, being left behind with nothing pointing at them.
//
// Where: ONEDRIVE_QA_DIR in .env (the synced "QA Automated Regression\Data"
// folder; it differs per computer). The STAGING copy never writes there: it
// writes to a throwaway folder in the system temp folder and says where.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { findRunFolder, finishedRuns } = require('./run-folders.cjs');
const { isStaging, ROOT } = require('./staging.cjs');
const { buildRun, combine } = require('../scripts/build-report-data.cjs');
const { RUN_FOLDER_RE, runFolderOf, runIdOfReport, runDirsIn } = require('./run-id.cjs');

const { PIN_FILES, readPin } = require('./run-pin.cjs');
const { uploadExcelReports } = require('./onedrive-excel.cjs');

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

// GEOs with a folder for this date, split into those with a finished run
// (results.json) and those without (e.g. a run stopped at the site check).
function geosForDate(reportsRoot, brand, date) {
  const brandDir = path.join(reportsRoot, brand);
  if (!fs.existsSync(brandDir)) return { ready: [], notReady: [] };
  const withDate = fs.readdirSync(brandDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('_') && fs.existsSync(path.join(brandDir, e.name, date)))
    .map(e => e.name);
  const hasResults = geo => finishedRuns(reportsRoot, brand, geo, date).length > 0;
  return { ready: withDate.filter(hasResults), notReady: withDate.filter(g => !hasResults(g)) };
}

// The run id of the run stored the old way, straight in the GEO folder (or null).
function flatRunId(geoDir) {
  const p = path.join(geoDir, 'report.json');
  if (!fs.existsSync(p)) return null;
  try { return runIdOfReport(JSON.parse(fs.readFileSync(p, 'utf8'))); } catch { return null; }
}

// Where a run goes in OneDrive: back into the GEO folder itself when that is
// where this same run was stored before 2026-12-10, else its own run folder.
function destinationFor(geoDir, runId) {
  return flatRunId(geoDir) === runId ? geoDir : path.join(geoDir, runFolderOf(runId));
}

// Whether OneDrive already has this run (in its own folder or the old way).
function inOneDrive(geoDir, runId) {
  return fs.existsSync(path.join(geoDir, runFolderOf(runId), 'report.json')) || flatRunId(geoDir) === runId;
}

// Empties a run's folder but keeps its pin file (keep.txt / .keep, a pinned
// release baseline) and, for a GEO folder, the other runs' own folders.
function clearKeepingPin(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (PIN_FILES.includes(e.name)) continue;
    if (e.isDirectory() && RUN_FOLDER_RE.test(e.name)) continue;
    fs.rmSync(path.join(dir, e.name), { recursive: true, force: true });
  }
}

// A pinned run's label goes into its report.json as "pin", so the results page
// shows the pin with no extra fetch (the page cannot read ".keep" at all).
function stampPin(runDir) {
  const pin = readPin(runDir);
  const reportPath = path.join(runDir, 'report.json');
  if (!pin || !fs.existsSync(reportPath)) return null;
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  report.pin = pin.label || 'Pinned release baseline';
  fs.writeFileSync(reportPath, JSON.stringify(report));
  return report.pin;
}

// The newest run stored for each GEO of a day: what the day's combined report shows.
function newestRunReports(dayDir) {
  const out = [];
  for (const geo of fs.readdirSync(dayDir, { withFileTypes: true }).filter(e => e.isDirectory())) {
    const runs = runDirsIn(path.join(dayDir, geo.name)).map(r => {
      const p = path.join(r.dir, 'report.json');
      let id = null;
      try { id = runIdOfReport(JSON.parse(fs.readFileSync(p, 'utf8'))); } catch { id = null; }
      return { p, id: id || '' };
    });
    if (runs.length) out.push(runs.sort((a, b) => a.id.localeCompare(b.id))[runs.length - 1].p);
  }
  return out;
}

/**
 * @param {object} opts
 * @param {string} opts.brand
 * @param {string} opts.date              YYYY-MM-DD
 * @param {Record<string,string>|null} [opts.reportFolders]  GEO -> pinned report-<port> folder (GUI)
 * @param {string} [opts.reportsRoot]     defaults to <repo>/Test Reports
 * @param {string|null} [opts.excelReportFile]  pinned workbook name (GUI), without .xlsx
 * @returns {{ log: string[], destination: string, staging: boolean }}
 */
function uploadToOneDrive({ brand, date, reportFolders = null, excelReportFile = null, reportsRoot = path.join(ROOT, 'Test Reports') }) {
  const { dir: dataDir, staging } = oneDriveDataDir();
  const log = [];
  const dayDir = path.join(dataDir, brand, date);
  // [{ geo, runDir, runId }]
  const runs = [];
  if (reportFolders) {
    // Pinned (GUI): exactly the reviewed run of each GEO; a missing one is an error.
    for (const geo of Object.keys(reportFolders)) {
      let runDir;
      try {
        runDir = findRunFolder(reportsRoot, brand, geo, date, reportFolders[geo]);
      } catch (err) {
        throw new Error(`${err.message} Nothing was uploaded to OneDrive.`);
      }
      runs.push({ geo, runDir, runId: path.basename(runDir) });
    }
  }
  // Both ways: every other finished run of the day that OneDrive does not have
  // yet goes too, so every run listed on the page has its report.
  const { ready, notReady } = geosForDate(reportsRoot, brand, date);
  if (!reportFolders && notReady.length) log.push(`Skipped ${notReady.join(', ')}: no finished run with results for ${date}.`);
  if (!reportFolders && ready.length === 0) throw new Error(`No finished ${brand} runs found for ${date}. Nothing was uploaded to OneDrive.`);
  for (const geo of ready) {
    for (const runId of finishedRuns(reportsRoot, brand, geo, date)) {
      if (runs.some(r => r.geo === geo && r.runId === runId)) continue;
      if (inOneDrive(path.join(dayDir, geo), runId)) { log.push(`${geo} ${runId}: already in OneDrive`); continue; }
      runs.push({ geo, runDir: path.join(reportsRoot, brand, geo, date, runId), runId });
    }
  }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-onedrive-build-'));
  try {
    // 1. Build every run locally first.
    for (const r of runs) {
      r.work = path.join(work, r.geo, r.runId);
      const built = buildRun(path.join(r.runDir, 'test-results', 'results.json'), {
        out: r.work, brand, geo: r.geo, date, run: r.runId,
      });
      log.push(...built.log.filter(l => !l.startsWith('report.json')));
    }

    // 2. Replace each run's folder in OneDrive with the new files.
    for (const r of runs) {
      const dest = destinationFor(path.join(dayDir, r.geo), r.runId);
      fs.mkdirSync(dest, { recursive: true });
      clearKeepingPin(dest);
      fs.cpSync(r.work, dest, { recursive: true });
      const pin = stampPin(dest);
      if (pin) log.push(`${r.geo} ${r.runId}: pinned run ("${pin}") — kept as a release baseline`);
    }

    // 3. The whole day in one file, from the newest run of every GEO now in
    //    OneDrive (including GEOs uploaded earlier for the same date).
    const dayReports = fs.existsSync(dayDir) ? newestRunReports(dayDir) : [];
    if (dayReports.length) log.push(combine(path.join(dayDir, 'report.json'), dayReports));

    // 4. The merged results the page reads, and the full history the next
    // upload builds on, always at the same paths. Rebuilt now that the runs are
    // in OneDrive, so each entry points at the report that is really there.
    const rebuilt = spawnSync(process.execPath, [path.join(ROOT, 'dashboard', 'build-data.cjs')], { encoding: 'utf8', env: process.env, windowsHide: true });
    if (rebuilt.status !== 0) {
      throw new Error(`The runs were copied to OneDrive, but data.json could not be rebuilt, so it was not updated: ${(rebuilt.stderr || rebuilt.stdout || '').trim().split(/\r?\n/).slice(-3).join(' ')}`);
    }
    log.push(...String(rebuilt.stdout).split(/\r?\n/).filter(l => /^Repaired |^Gave /.test(l)));
    for (const file of ['data.json', 'history.json']) {
      const src = path.join(ROOT, 'dashboard', 'public', file);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(dataDir, file));
        log.push(`${file} updated`);
      } else {
        log.push(`WARNING: dashboard/public/${file} not found, so Data/${file} was not updated`);
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }

  // 5. Older reports get the run name they were missing (once; then a no-op).
  log.push(...stampRunNames(dataDir));

  // 6. The run's Excel workbook(s), in their own folder by date.
  const excel = uploadExcelReports({ brand, date, dataDir, pinned: excelReportFile });
  log.push(...excel.log);

  const destination = dayDir;
  if (!staging) log.push(markOnlineOnly([destination, path.join(dataDir, 'data.json'), path.join(dataDir, 'history.json'), ...excel.files.map(f => path.join(excel.dest, path.basename(f)))]));
  log.push(staging
    ? `STAGING: written to a throwaway folder, NOT the shared OneDrive folder: ${destination}`
    : `Uploaded to OneDrive: ${destination} (OneDrive finishes sending it to the cloud in the background)`);
  return { log, destination, staging };
}

// Every country report.json with no run-HH-MM-SS name (runs from before the
// run folders existed carry "test-results") gets one, worked out from its start
// time (helpers/run-id.cjs), so the results page can tell which run a report
// is (PLAN.md 2026-12-10, "A run name in every report"). The day-level
// report.json files (geo "all") are left alone. Only these small files are
// written; nothing is moved or deleted.
function stampRunNames(dataDir) {
  let named = 0;
  const failed = [];
  const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
  for (const brand of fs.readdirSync(dataDir).filter(n => !n.startsWith('_') && !n.startsWith('.') && isDir(path.join(dataDir, n)))) {
    for (const date of fs.readdirSync(path.join(dataDir, brand)).filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n))) {
      const day = path.join(dataDir, brand, date);
      if (!isDir(day)) continue;
      for (const geo of fs.readdirSync(day).filter(n => isDir(path.join(day, n)))) {
        for (const r of runDirsIn(path.join(day, geo))) {
          const p = path.join(r.dir, 'report.json');
          try {
            const report = JSON.parse(fs.readFileSync(p, 'utf8'));
            if (report.geo === 'all' || /^run-\d{2}-\d{2}-\d{2}$/.test(report.run || '')) continue;
            const id = runIdOfReport(report);
            if (!id) continue;
            report.runFolder = report.run;
            report.run = id;
            fs.writeFileSync(p, JSON.stringify(report));
            named++;
          } catch (err) {
            failed.push(`${brand}/${date}/${geo}${r.rel ? `/${r.rel}` : ''}: ${err.message}`);
          }
        }
      }
    }
  }
  const log = [];
  if (named) log.push(`Gave ${named} older report(s) their run name (worked out from when each run started).`);
  for (const f of failed) log.push(`WARNING: could not give a run name to ${f}`);
  return log;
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

module.exports = { uploadToOneDrive, findRunFolder, markOnlineOnly, oneDriveDataDir, stampRunNames };

// Command line, so the GUI can run it as a separate process (it takes minutes
// per GEO and would otherwise freeze the GUI):
//   node helpers/onedrive-upload.cjs --brand MC --date 2026-11-23
//   PINNED_REPORT_FOLDERS='{"ES":"report-9371"}' pins exact runs (the GUI sets it after Review).
//   EXCEL_REPORT_FILE=SC-2026-12-09-10-00-00 pins the workbook (also set by the GUI).
// Prints one line per step; exit code 1 when nothing (or not everything) was uploaded.
if (require.main === module) {
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const argv = process.argv.slice(2);
  const get = k => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  try {
    const pinned = process.env.PINNED_REPORT_FOLDERS ? JSON.parse(process.env.PINNED_REPORT_FOLDERS) : null;
    const { log } = uploadToOneDrive({ brand: get('brand'), date: get('date'), reportFolders: pinned, excelReportFile: process.env.EXCEL_REPORT_FILE || null });
    for (const line of log) console.log(line);
  } catch (err) {
    console.log(`OneDrive upload did not finish: ${err.message}`);
    process.exit(1);
  }
}
