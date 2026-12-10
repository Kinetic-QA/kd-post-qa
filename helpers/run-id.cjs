// One run = one run id, everywhere (PLAN.md, "Finding: Two Runs in One Day...",
// 2026-12-10). A run id is the name of the run's own folder on this computer,
// "run-HH-MM-SS", in the local clock time the run started.
//
// In the shared OneDrive folder each run has its own folder:
//   Data/<BRAND>/<date>/<GEO>/<HH-MM-SS>/report.json
// Runs uploaded before 2026-12-10 sit directly in Data/<BRAND>/<date>/<GEO>/
// (one per brand + date + country) and stay there; nothing is moved.
//
// Runs from before the run-HH-MM-SS folders existed (until mid-November 2026)
// have no folder name to go by; their report.json carries run "test-results".
// Their id is worked out from the run's start time instead: report.json's
// generatedAt (Playwright's start time, UTC) turned into this computer's local
// clock time, which is how every run-HH-MM-SS folder name is made. Never
// compare generatedAt itself with a local time: they are hours apart.

const fs = require('fs');
const path = require('path');

const RUN_ID_RE = /^run-(\d{2})-(\d{2})-(\d{2})$/;
const RUN_FOLDER_RE = /^\d{2}-\d{2}-\d{2}$/;

const isRunId = s => RUN_ID_RE.test(String(s || ''));

// "2026-12-04T10:44:07.873Z" -> "run-18-44-07" on a UTC+8 computer.
function runIdFromStart(isoUtc) {
  const t = new Date(isoUtc);
  if (Number.isNaN(t.getTime())) return null;
  const p = n => String(n).padStart(2, '0');
  return `run-${p(t.getHours())}-${p(t.getMinutes())}-${p(t.getSeconds())}`;
}

// The local date a start time falls on, to check the id belongs to the run's day.
function localDateOf(isoUtc) {
  const t = new Date(isoUtc);
  const p = n => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

// The run id a report.json stands for: its own run name, or (older reports)
// one worked out from its start time.
function runIdOfReport(report) {
  if (isRunId(report?.run)) return report.run;
  return report?.generatedAt ? runIdFromStart(report.generatedAt) : null;
}

const runFolderOf = runId => (isRunId(runId) ? runId.slice('run-'.length) : null);
const runIdOfFolder = folder => (RUN_FOLDER_RE.test(folder) ? `run-${folder}` : null);

// "2026-12-04" + "run-18-44-07" -> "2026-12-04T18:44:07.000" (local, no Z),
// the same shape every runTime in data.json already has.
function runTimeOf(date, runId) {
  const m = String(runId || '').match(RUN_ID_RE);
  return m ? `${date}T${m[1]}:${m[2]}:${m[3]}.000` : null;
}

// Where a run's report.json lives, relative to Data/. A run with no id (an
// old entry whose report was never uploaded) keeps the old flat path.
function reportUrlFor(brand, date, geo, runId) {
  const folder = runFolderOf(runId);
  return folder ? `${brand}/${date}/${geo}/${folder}/report.json` : `${brand}/${date}/${geo}/report.json`;
}

/**
 * Every run stored in one OneDrive country folder (Data/<BRAND>/<date>/<GEO>/):
 * the old flat run (report.json right in the folder) if there is one, plus one
 * per HH-MM-SS run folder.
 * @returns {{ dir: string, folder: string|null, rel: string }[]}  folder null = the flat run
 */
function runDirsIn(geoDir) {
  if (!fs.existsSync(geoDir)) return [];
  const out = [];
  if (fs.existsSync(path.join(geoDir, 'report.json'))) out.push({ dir: geoDir, folder: null, rel: '' });
  for (const e of fs.readdirSync(geoDir, { withFileTypes: true })) {
    if (e.isDirectory() && RUN_FOLDER_RE.test(e.name)) out.push({ dir: path.join(geoDir, e.name), folder: e.name, rel: e.name });
  }
  return out;
}

module.exports = {
  RUN_FOLDER_RE, isRunId, runIdFromStart, localDateOf, runIdOfReport,
  runFolderOf, runIdOfFolder, runTimeOf, reportUrlFor, runDirsIn,
};
