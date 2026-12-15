// What the shared OneDrive folder already holds, so a new snapshot is built on
// top of it instead of replacing it. Every machine only has its own Test
// Reports/, so a snapshot built from local files alone drops any run that was
// only ever tested on another machine (2026-11-13: the second laptop's upload
// removed the 10-29..10-31 ES runs from the results page).
//
// The OneDrive Data folder carries history.json (every run + every test,
// written by build-data.cjs and copied there on each upload). If it is not
// there yet, the base is rebuilt from Data/data.json instead.
//
// One entry per run (2026-12-10, PLAN.md "Finding: Two Runs in One Day..."):
// runs are told apart by their run id (helpers/run-id.cjs), so two runs of the
// same brand + country on the same day are both kept. Nothing picks a winner.

const fs = require('fs');
const path = require('path');
const { ROOT } = require('../helpers/staging.cjs');
require('dotenv').config({ path: path.join(ROOT, '.env'), quiet: true });
const { oneDriveDataDir } = require('../helpers/onedrive-upload.cjs');
const { isRunId, runIdOfReport, runTimeOf, localDateOf } = require('../helpers/run-id.cjs');

function readJson(file) {
  if (!fs.existsSync(file)) return null;
  // A half-synced or damaged file must stop the build, not be read as "empty":
  // building on top of nothing is exactly the wipe this exists to prevent.
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const dayKey = r => `${r.brand}|${r.geo}|${r.date}`;
const runKey = r => `${dayKey(r)}|${r.run || ''}`;

// data.json only lists each past run's pass/fail counts, plus the tests of each
// brand's latest run — enough to put every run back, with total/skipped worked
// out from the tests where they're present.
function runsFromDataJson(data) {
  const testsByRun = new Map();
  for (const t of data.tests || []) {
    const k = runKey(t);
    if (!testsByRun.has(k)) testsByRun.set(k, []);
    testsByRun.get(k).push(t);
  }
  const runs = [];
  for (const day of data.days || []) {
    for (const e of day.entries || []) {
      const tests = testsByRun.get(runKey({ ...e, date: day.date })) || [];
      const executed = (e.passed || 0) + (e.failed || 0) + (e.flaky || 0);
      const skipped = tests.filter(t => t.status === 'skipped').length;
      runs.push({
        brand: e.brand, geo: e.geo, date: day.date, ...(e.run ? { run: e.run } : {}), runTime: e.runTime,
        total: Math.max(tests.length, executed + skipped), passed: e.passed || 0, failed: e.failed || 0,
        skipped, flaky: e.flaky || 0, specs: e.specs || [], reportUrl: e.reportUrl,
      });
    }
  }
  return { runs, tests: data.tests || [] };
}

// Returns { runs, tests, source, dir }. An empty OneDrive folder is an empty
// base; a missing ONEDRIVE_QA_DIR or an unreadable file throws.
async function loadOneDriveBase() {
  const { dir } = oneDriveDataDir();
  const history = readJson(path.join(dir, 'history.json'));
  if (history && Array.isArray(history.runs)) {
    return { runs: history.runs, tests: history.tests || [], source: 'OneDrive history.json', dir };
  }
  const data = readJson(path.join(dir, 'data.json'));
  if (data) return { ...runsFromDataJson(data), source: 'OneDrive data.json (no history.json there yet)', dir };
  return { runs: [], tests: [], source: 'nothing in OneDrive yet', dir };
}

// A stored report.json in the same shape as a data.json entry and its test
// rows: one row per check (a retried check counts once, with its last result),
// named the way the Excel workbooks name them ("FF-01: Feedback Form ...", with
// " (passed after retry)" / " (failed even after retry)"). A flaky check is
// counted as flaky only, never also as passed (same rule as build-data.cjs's
// oneCountingRule). A check's device comes from its project: "ES-mobile" is mobile.
function summarizeReport(report, { brand, date, geo, reportUrl }) {
  const run = runIdOfReport(report);
  const humanize = file => String(file).split('/').pop().replace(/\.spec\.ts$/, '').replace(/-/g, ' ');
  const checks = new Map();
  for (const s of report.specs || []) {
    for (const t of s.tests || []) {
      const k = `${s.file}|${t.geo}|${t.id}|${t.name}`;
      if (!checks.has(k)) checks.set(k, { spec: humanize(s.file), id: t.id, name: t.name, device: /-mobile$/.test(String(t.geo)) ? 'mobile' : 'desktop', attempts: [] });
      checks.get(k).attempts.push(t);
    }
  }
  const tests = [];
  const counts = { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0 };
  for (const c of checks.values()) {
    const attempts = c.attempts.sort((a, b) => (a.retry || 0) - (b.retry || 0));
    const last = attempts[attempts.length - 1].status;
    const retried = attempts.length > 1 || (attempts[0].retry || 0) > 0;
    let status = last === 'passed' ? 'passed' : last === 'skipped' ? 'skipped' : 'failed';
    let suffix = '';
    if (status === 'passed' && retried) { status = 'flaky'; suffix = ' (passed after retry)'; }
    else if (status === 'failed' && retried) suffix = ' (failed even after retry)';
    counts.total++;
    counts[status]++;
    tests.push({ date, brand, geo, spec: c.spec, testName: `${c.id ? `${c.id}: ` : ''}${c.name}${suffix}`, status, device: c.device, reportUrl, run });
  }
  const entry = {
    brand, geo, date, run, runTime: runTimeOf(date, run),
    ...counts, specs: [...new Set(tests.map(t => t.spec))].sort((a, b) => a.localeCompare(b)), reportUrl,
  };
  return { entry, tests };
}

/**
 * The repair (PLAN.md, "Hand-off: the 4 December SC Repair...", 2026-12-10).
 * Runs on every upload, so it is repeatable, and does nothing once every entry
 * carries its run id. For each entry that has no run id yet and whose stored
 * report can be read:
 *  - if the report has the same number of checks and failures as the entry, it
 *    is the same run: the entry takes the report's run id and its runTime from
 *    that id (the country's own start, not the whole session's);
 *  - otherwise the report is a different run of that day (a later upload wrote
 *    over the earlier one). The report's run gets its own entry, built from the
 *    report. The entry that was counted stays too, as what it is: a run whose
 *    report was not kept (reportUrl null, reportNotKept true), so nothing points
 *    it at another run's report. If that earlier run is still on this computer
 *    it comes back as a proper entry with its own id once it is uploaded, and
 *    the report-less entry is dropped (see mergeWithOneDrive).
 * An entry whose report cannot be read is left as it is.
 * @returns {{ runs, tests, log: string[] }}
 */
function repairBase(base, dataDir) {
  const log = [];
  const runs = [];
  const rebuiltDays = new Map(); // dayKey -> test rows rebuilt from the report
  const namedDays = new Map();   // dayKey -> run id, for test rows of entries that just get the id
  for (const r of base.runs) {
    if (r.run || !r.reportUrl) { runs.push(r); continue; }
    // An entry from the Netlify days points at "/reports/.../index.html"; its
    // country may still have a report.json in OneDrive the old way, which is
    // checked the same way (I36 UK and COM, 2026-09-03: small re-runs).
    const reportUrl = String(r.reportUrl).startsWith('/') ? `${r.brand}/${r.date}/${r.geo}/report.json` : r.reportUrl;
    let report = null;
    try { report = readJson(path.join(dataDir, ...reportUrl.split('/'))); } catch { report = null; }
    const { entry, tests } = report ? summarizeReport(report, { brand: r.brand, date: r.date, geo: r.geo, reportUrl }) : {};
    // An id worked out from the start time must land on the run's own day.
    const usable = entry?.run && (isRunId(report.run) || localDateOf(report.generatedAt) === r.date);
    if (!usable) { runs.push(r); continue; }
    if (entry.total === r.total && entry.failed === r.failed) {
      runs.push({ ...r, run: entry.run, runTime: entry.runTime, reportUrl });
      namedDays.set(dayKey(r), entry.run);
    } else {
      runs.push({ ...r, run: null, reportUrl: null, reportNotKept: true }, entry);
      rebuiltDays.set(dayKey(r), tests);
      log.push(`Repaired ${r.brand} ${r.geo} ${r.date}: the entry counted another run (${r.total} checks, ${r.failed} failed) than its stored report ` +
        `${entry.run} (${entry.total} checks, ${entry.failed} failed). Both are now listed; the first one is marked "report not kept".`);
    }
  }
  const tests = [];
  for (const t of base.tests) {
    if (t.run) { tests.push(t); continue; }
    const k = dayKey(t);
    if (rebuiltDays.has(k)) tests.push({ ...t, reportUrl: null });
    else tests.push(namedDays.has(k) ? { ...t, run: namedDays.get(k) } : t);
  }
  for (const rebuilt of rebuiltDays.values()) tests.push(...rebuilt);
  if (namedDays.size) log.push(`Gave ${namedDays.size} older entr${namedDays.size === 1 ? 'y' : 'ies'} the run id of the report it points at.`);
  return { runs, tests, log };
}

/**
 * Every run from both sides. The same run (same brand, country, day and run id)
 * on both sides: this computer's copy is used. An older entry with no run id is
 * only kept while this computer has no run for that brand, country and day.
 * A run on this computer that cannot be tied to a run id (its run folder was
 * already cleared from this computer, only the Excel workbook is left) is only
 * added for a day OneDrive has nothing for, so it is never counted twice.
 */
function mergeWithOneDrive(base, local) {
  const baseDays = new Set(base.runs.map(dayKey));
  const localRuns = local.runs.filter(r => r.run || !baseDays.has(dayKey(r)));
  const localKeptKeys = new Set(localRuns.map(runKey));
  const localDays = new Set(localRuns.map(dayKey));
  const keepBase = r => (r.run ? !localKeptKeys.has(runKey(r)) : !localDays.has(dayKey(r)));
  const keptBase = base.runs.filter(keepBase);
  const keptKeys = new Set(keptBase.map(runKey));
  return {
    runs: [...keptBase, ...localRuns],
    tests: [
      ...base.tests.filter(t => keptKeys.has(runKey(t))),
      ...local.tests.filter(t => localKeptKeys.has(runKey(t))),
    ],
  };
}

module.exports = { loadOneDriveBase, mergeWithOneDrive, runsFromDataJson, repairBase, summarizeReport, runKey, dayKey };
