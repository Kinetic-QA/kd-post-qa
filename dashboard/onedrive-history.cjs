// What the shared OneDrive folder already holds, so a new snapshot is built on
// top of it instead of replacing it. Every machine only has its own Test
// Reports/, so a snapshot built from local files alone drops any run that was
// only ever tested on another machine (2026-11-13: the second laptop's upload
// removed the 10-29..10-31 ES runs from the results page).
//
// The OneDrive Data folder carries history.json (every run + every test,
// written by build-data.cjs and copied there on each upload). If it is not
// there yet, the base is rebuilt from Data/data.json instead.

const fs = require('fs');
const path = require('path');
const { ROOT } = require('../helpers/staging.cjs');
require('dotenv').config({ path: path.join(ROOT, '.env'), quiet: true });
const { oneDriveDataDir } = require('../helpers/onedrive-upload.cjs');

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  // A half-synced or damaged file must stop the build, not be read as "empty":
  // building on top of nothing is exactly the wipe this exists to prevent.
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// data.json only lists each past run's pass/fail counts, plus the tests of each
// brand's latest run — enough to put every run back, with total/skipped worked
// out from the tests where they're present.
function runsFromDataJson(data) {
  const testsByRun = new Map();
  for (const t of data.tests || []) {
    const k = `${t.brand}|${t.geo}|${t.date}`;
    if (!testsByRun.has(k)) testsByRun.set(k, []);
    testsByRun.get(k).push(t);
  }
  const runs = [];
  for (const day of data.days || []) {
    for (const e of day.entries || []) {
      const tests = testsByRun.get(`${e.brand}|${e.geo}|${day.date}`) || [];
      const executed = (e.passed || 0) + (e.failed || 0) + (e.flaky || 0);
      const skipped = tests.filter(t => t.status === 'skipped').length;
      runs.push({
        brand: e.brand, geo: e.geo, date: day.date, runTime: e.runTime,
        total: Math.max(tests.length, executed + skipped), passed: e.passed || 0, failed: e.failed || 0,
        skipped, flaky: e.flaky || 0, specs: e.specs || [], reportUrl: e.reportUrl,
      });
    }
  }
  return { runs, tests: data.tests || [] };
}

// Returns { runs, tests, source }. An empty OneDrive folder is an empty base;
// a missing ONEDRIVE_QA_DIR or an unreadable file throws.
async function loadOneDriveBase() {
  const { dir } = oneDriveDataDir();
  const history = readJson(path.join(dir, 'history.json'));
  if (history && Array.isArray(history.runs)) {
    return { runs: history.runs, tests: history.tests || [], source: 'OneDrive history.json' };
  }
  const data = readJson(path.join(dir, 'data.json'));
  if (data) return { ...runsFromDataJson(data), source: 'OneDrive data.json (no history.json there yet)' };
  return { runs: [], tests: [], source: 'nothing in OneDrive yet' };
}

// Same rule build-data.cjs's keepFullRunPerGeoDay uses within one machine, applied
// across machines: for one brand+GEO+day the fullest run wins, newest on a tie.
// `pinned` (the run just reviewed in the GUI) always wins over what OneDrive has.
function mergeWithOneDrive(base, local, isPinned = () => false) {
  const keyOf = r => `${r.brand}|${r.geo}|${r.date}`;
  const baseByKey = new Map(base.runs.map(r => [keyOf(r), r]));
  const localWins = new Set();
  for (const r of local.runs) {
    const b = baseByKey.get(keyOf(r));
    if (!b || isPinned(r) || r.total > b.total || (r.total === b.total && String(r.runTime) >= String(b.runTime))) {
      localWins.add(keyOf(r));
    }
  }
  const localKeys = new Set(local.runs.map(keyOf));
  const runs = [
    ...base.runs.filter(r => !localWins.has(keyOf(r))),
    ...local.runs.filter(r => localWins.has(keyOf(r))),
  ];
  const tests = [
    ...base.tests.filter(t => !localWins.has(keyOf(t))),
    ...local.tests.filter(t => localWins.has(keyOf(t))),
  ];
  const fromOneDrive = runs.filter(r => !localKeys.has(keyOf(r)) || !localWins.has(keyOf(r))).length;
  return { runs, tests, fromOneDrive };
}

module.exports = { loadOneDriveBase, mergeWithOneDrive, runsFromDataJson };
