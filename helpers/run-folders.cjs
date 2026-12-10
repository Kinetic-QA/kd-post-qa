// Which run-<HH-MM-SS> folder holds a GEO's results for a date.
// Shared by the OneDrive upload (helpers/onedrive-upload.cjs) and the GUI's
// Review / Triage / Jira draft (gui/server.ts), so "the run on screen" means
// the same folder everywhere.
//
// When the GUI pins an exact report-<port> folder, the matching run is the one
// whose port (worked out the same way playwright.config.ts does) is that
// number — never "the newest" or "the fullest", which could be a different
// run of the same day. Without a pin, the newest run with results is used.

const fs = require('fs');
const path = require('path');
const { portForKey } = require('./report-port.cjs');

// Every run-<HH-MM-SS> folder of a brand + country + day that finished with
// results, oldest first.
function finishedRuns(reportsRoot, brand, geo, date) {
  const dayDir = path.join(reportsRoot, brand, geo, date);
  if (!fs.existsSync(dayDir)) return [];
  return fs.readdirSync(dayDir, { withFileTypes: true })
    .filter(e => e.isDirectory() && /^run-/.test(e.name) && fs.existsSync(path.join(dayDir, e.name, 'test-results', 'results.json')))
    .map(e => e.name)
    .sort();
}

function findRunFolder(reportsRoot, brand, geo, date, pinnedReportFolder) {
  const dayDir = path.join(reportsRoot, brand, geo, date);
  if (!fs.existsSync(dayDir)) throw new Error(`No ${brand} ${geo} results for ${date} on this computer.`);
  const runs = finishedRuns(reportsRoot, brand, geo, date);
  if (runs.length === 0) throw new Error(`${brand} ${geo} ${date} has no finished run with results to upload.`);

  if (pinnedReportFolder) {
    const port = Number(String(pinnedReportFolder).replace(/^report-/, ''));
    const matches = runs.filter(r => portForKey(`${brand}-${geo}-${date}-${r.slice('run-'.length)}`) === port);
    if (matches.length === 1) return path.join(dayDir, matches[0]);
    throw new Error(matches.length === 0
      ? `Could not find the results that belong to ${geo}'s report (${pinnedReportFolder}).`
      : `${geo}'s report (${pinnedReportFolder}) matches more than one run on ${date}, so it is not clear which one is meant.`);
  }
  const newest = runs
    .map(r => ({ r, t: fs.statSync(path.join(dayDir, r)).mtimeMs }))
    .sort((a, b) => b.t - a.t)[0].r;
  return path.join(dayDir, newest);
}

module.exports = { findRunFolder, finishedRuns };
