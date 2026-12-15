// Scans Test Reports/<brand>/<geo>/<date>/*.xlsx and combined-reports/<BRAND>-<date>.xlsx
// (same fixed-row layout excel-reporter.cjs writes, same walk gui/server.ts's
// scanRunReports()/scanCombinedReports() do for the live GUI dashboard) and
// bakes the result into dashboard/public/data.json — the snapshot the upload
// copies to Data/data.json in the shared OneDrive folder, where the QA
// Automated Regression page reads it (that page cannot see this machine's
// local Test Reports/ folder).
//
// Usage: node dashboard/build-data.cjs
// The GUI's Upload button and upload-todays-results.cjs run this before every upload.
//
// One entry per run (2026-12-10, PLAN.md "Finding: Two Runs in One Day..."):
// every run keeps its own entry and test rows, tagged with its run id
// ("run-HH-MM-SS", helpers/run-id.cjs), and Run history lists each one. Before
// this, only the fullest run of a brand + country + day was kept, so the counts
// could come from one run while the stored report was another (4 Dec SC ES).
// Where one number per country and day is needed (the brand headline, the top
// cards, a day's totals) each check counts once, with its newest result that
// day (Reeve, 2026-12-10).

const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { loadOneDriveBase, mergeWithOneDrive, repairBase, runKey, dayKey } = require('./onedrive-history.cjs');
const { runIdOfFolder, runIdOfReport, runFolderOf, runTimeOf, reportUrlFor } = require('../helpers/run-id.cjs');
const { portForKey } = require('../helpers/report-port.cjs');
const { finishedRuns } = require('../helpers/run-folders.cjs');

// QA_DATA_ROOT: read another folder's Test Reports/ + combined-reports/ (staging
// uses it to check a snapshot against the live folder's real runs). The snapshot is
// still written next to this script.
const ROOT = process.env.QA_DATA_ROOT || path.join(__dirname, '..');

function normalizeStatus(raw) {
  const upper = String(raw || '').toUpperCase();
  if (upper === 'PASSED') return 'passed';
  if (upper === 'FLAKY') return 'flaky';
  if (upper === 'SKIPPED') return 'skipped';
  return 'failed';
}

function humanizeSpecName(base) {
  return base.replace(/\.spec\.ts$/, '').replace(/-/g, ' ');
}

// Recovers which run this xlsx belongs to — mirrors gui/server.ts's
// parseXlsxRunInfo(). New files are named
// "<base>_<local-timestamp-with-dashes>_<port>.xlsx" (excel-reporter.cjs) —
// no trailing Z: the digits are this machine's own local wall clock, not
// UTC (see helpers/run-token.cjs), so re-parsing without a timezone
// designator lands back on that same local instant. Older files (written
// before that suffix existed) fall back to the file's own mtime so every
// run still gets a distinguishable runTime to group/sort same-day reruns by.
function parseXlsxRunInfo(filePath, fileName) {
  const m = fileName.match(/_(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})(?:_(\d+))?\.xlsx$/);
  if (m) {
    const [, datePart, hh, mm, ss, ms, port] = m;
    return { runTime: `${datePart}T${hh}:${mm}:${ss}.${ms}`, port: port ? Number(port) : null };
  }
  return { runTime: fs.statSync(filePath).mtime.toISOString(), port: null };
}

// Each workbook country sheet is one device: "ES" desktop, "ES-mobile" mobile.
const deviceOfSheet = name => (/-mobile$/.test(name) ? 'mobile' : 'desktop');

// One counting rule for every entry (2026-12-10): `passed` never includes a
// flaky check, so total = passed + failed + skipped + flaky, the same as the
// test rows (status "passed" or "flaky", never both). Workbooks written since
// about October count a flaky check inside "Passed" as well; older ones did
// not, so data.json held both. An entry whose passed + failed + skipped already
// equals its total counted the flaky ones twice: they are taken out of passed.
// Running this again changes nothing.
function oneCountingRule(r) {
  if (!r.flaky || typeof r.total !== 'number') return r;
  return r.passed + r.failed + (r.skipped || 0) === r.total ? { ...r, passed: r.passed - r.flaky } : r;
}

// The finished run-HH-MM-SS folders (with at least one test) of one brand +
// country + day on this computer. A run stopped right after it started is left
// out, so it can never be taken for the session's real run.
function localRunIds(brand, geo, date) {
  return finishedRuns(path.join(ROOT, 'Test Reports'), brand, geo, date).filter(r => /^run-\d{2}-\d{2}-\d{2}$/.test(r));
}

// Which run folder a combined workbook's country sheet came from. A GUI
// session (one workbook, token = when it started) runs its countries one after
// another, each in its own run-HH-MM-SS folder, so a country's run is its first
// folder from the session's start up to the next session of that brand and day.
function runIdForSession(brand, geo, date, token, nextToken) {
  const from = `run-${token}`;
  const until = nextToken ? `run-${nextToken}` : null;
  return localRunIds(brand, geo, date).find(r => r >= from && (!until || r < until)) || null;
}

// Which run folder a loose per-country workbook came from: its file name ends
// in the run's report port, worked out from the folder name (helpers/report-port.cjs).
function runIdForPort(brand, geo, date, port) {
  if (!port) return null;
  return localRunIds(brand, geo, date).find(r => portForKey(`${brand}-${geo}-${date}-${r.slice('run-'.length)}`) === port) || null;
}

// Detail table starts at row 12 (Test File/Test Name/Status in cols 1-3) —
// see excel-reporter.cjs's _writeSheet: summary block is 9 rows, header at
// summary.length + 2 = row 11.
function extractTestRows(sheet) {
  const rows = [];
  for (let row = 12; ; row++) {
    const fileCell = sheet.getRow(row).getCell(1).value;
    if (!fileCell) break;
    const file = String(fileCell);
    const base = file.split('/').pop() || file;
    const statusCell = sheet.getRow(row).getCell(3).value;
    rows.push({
      spec: humanizeSpecName(base),
      testName: String(sheet.getRow(row).getCell(2).value || ''),
      status: normalizeStatus(statusCell),
    });
  }
  return rows;
}

// A run as an entry: with a run id it gets that run's own runTime and the path
// of its own folder in OneDrive (Data/<BRAND>/<date>/<GEO>/<HH-MM-SS>/report.json,
// corrected later to the old flat path if OneDrive holds it there). Without
// one (its run folder is no longer on this computer) it keeps the workbook's
// time and the old flat path.
const withRun = (brand, geo, date, run, runTime) => ({
  run,
  runTime: run ? runTimeOf(date, run) : runTime,
  reportUrl: reportUrlFor(brand, date, geo, run),
});

async function scanRunReports() {
  const rootDir = path.join(ROOT, 'Test Reports');
  const reports = [];
  const tests = [];

  // Scan combined-reports/ FIRST so its (brand, geo, date) combos are known
  // before the loose per-GEO xlsx walk below — a brand/GEO/date run into
  // combined-reports/<BRAND>-<date>.xlsx (the normal multi-GEO flow) also
  // leaves its own loose Test Reports/<brand>/<geo>/<date>/*.xlsx behind,
  // and counting both double-counted that GEO's totals (confirmed live:
  // SC ES 2026-09-09 appeared twice — once from its own es_*.xlsx, once
  // from the combined workbook's ES sheet). The combined workbook is
  // treated as canonical since it is the run the GUI's Review and Upload
  // buttons work from.
  const combined = await scanCombinedReports();
  const combinedKeys = new Set(combined.reports.map(r => `${r.brand}|${r.geo}|${r.date}`));

  if (!fs.existsSync(rootDir)) {
    return { reports: combined.reports, tests: combined.tests };
  }

  for (const brand of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (!brand.isDirectory()) continue;
    const brandDir = path.join(rootDir, brand.name);

    for (const geo of fs.readdirSync(brandDir, { withFileTypes: true })) {
      if (!geo.isDirectory() || geo.name.startsWith('_')) continue;
      const geoDir = path.join(brandDir, geo.name);

      for (const dateEntry of fs.readdirSync(geoDir, { withFileTypes: true })) {
        if (!dateEntry.isDirectory() || !/^\d{4}-\d{2}-\d{2}$/.test(dateEntry.name)) continue;
        if (combinedKeys.has(`${brand.name}|${geo.name}|${dateEntry.name}`)) continue;
        const dateDir = path.join(geoDir, dateEntry.name);

        const xlsxFiles = fs.readdirSync(dateDir).filter(f => f.endsWith('.xlsx'));

        for (const file of xlsxFiles) {
          try {
            const filePath = path.join(dateDir, file);
            const parsed = parseXlsxRunInfo(filePath, file);
            const run = runIdForPort(brand.name, geo.name, dateEntry.name, parsed.port);
            const at = withRun(brand.name, geo.name, dateEntry.name, run, parsed.runTime);
            const wb = new ExcelJS.Workbook();
            await wb.xlsx.readFile(filePath);

            let total = 0, passed = 0, failed = 0, skipped = 0, flaky = 0;
            const specSet = new Set();
            wb.eachSheet(sheet => {
              if (sheet.name === 'Summary') return;
              total += Number(sheet.getRow(2).getCell(2).value) || 0;
              passed += Number(sheet.getRow(3).getCell(2).value) || 0;
              failed += Number(sheet.getRow(4).getCell(2).value) || 0;
              skipped += Number(sheet.getRow(5).getCell(2).value) || 0;
              flaky += Number(sheet.getRow(9).getCell(2).value) || 0;

              for (const row of extractTestRows(sheet)) {
                specSet.add(row.spec);
                tests.push({
                  date: dateEntry.name,
                  brand: brand.name,
                  geo: geo.name,
                  spec: row.spec,
                  testName: row.testName,
                  status: row.status,
                  device: deviceOfSheet(sheet.name),
                  reportUrl: at.reportUrl,
                  run: at.run,
                  runTime: at.runTime,
                  src: filePath,
                });
              }
            });

            reports.push({
              brand: brand.name,
              geo: geo.name,
              date: dateEntry.name,
              run: at.run,
              runTime: at.runTime,
              src: filePath,
              total, passed, failed, skipped, flaky,
              specs: [...specSet].sort((a, b) => a.localeCompare(b)),
              reportUrl: at.reportUrl,
            });
          } catch {
            // Skip a corrupt/partially-written workbook rather than failing
            // the whole build over one bad file.
          }
        }
      }
    }
  }

  reports.push(...combined.reports);
  tests.push(...combined.tests);

  return oneEntryPerRun(reports, tests);
}

// Every run stays (2026-12-10). Only the same run read twice is merged: two
// workbooks tied to the same run folder, or two runs with no run id at the
// same time. The run without a run id keeps "run": null in its entry.
function oneEntryPerRun(reports, tests) {
  const idOf = r => `${runKey(r)}|${r.run ? '' : r.runTime}`;
  const kept = new Map();
  for (const r of reports) {
    const cur = kept.get(idOf(r));
    if (!cur || r.total > cur.total) kept.set(idOf(r), r);
  }
  // A test row belongs to the workbook it was read from (src), so only the
  // kept workbook's rows stay, desktop and mobile copies included.
  const keptSrc = new Set([...kept.values()].map(r => `${idOf(r)}|${r.src}`));
  const keptReports = [...kept.values()].map(({ src, ...r }) => ({ ...r, run: r.run || null }));
  const keptTests = tests
    .filter(t => keptSrc.has(`${idOf(t)}|${t.src}`))
    .map(({ runTime, src, ...rest }) => ({ ...rest, run: rest.run || null }));
  return {
    reports: keptReports.sort((a, b) => b.date.localeCompare(a.date)),
    tests: keptTests.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

async function scanCombinedReports() {
  const combinedDir = path.join(ROOT, 'combined-reports');
  const reports = [];
  const tests = [];
  if (!fs.existsSync(combinedDir)) return { reports, tests };

  // The trailing -<HH-mm-ss> run token (added when the GUI's /run creates
  // the session — see gui/server.ts's excelReportFile) tells us exactly
  // which session this workbook belongs to; older files written before
  // that token existed still match via the optional group and fall back
  // to file mtime below. No trailing Z: the token is this machine's local
  // wall clock, not UTC (see helpers/run-token.cjs).
  const NAME_RE = /^([A-Za-z0-9]+)-(\d{4}-\d{2}-\d{2})(?:-(\d{2}-\d{2}-\d{2}))?\.xlsx$/;
  const files = fs.readdirSync(combinedDir).filter(f => NAME_RE.test(f));
  // Every session start per brand + day, to tell where one session's runs end.
  const tokensByDay = new Map();
  for (const f of files) {
    const [, brand, date, token] = f.match(NAME_RE);
    if (!token) continue;
    if (!tokensByDay.has(`${brand}|${date}`)) tokensByDay.set(`${brand}|${date}`, []);
    tokensByDay.get(`${brand}|${date}`).push(token);
  }
  for (const list of tokensByDay.values()) list.sort();

  for (const file of files) {
    const [, brand, date, token] = file.match(NAME_RE);
    const runTime = token
      ? `${date}T${token.replace(/-/g, ':')}.000`
      : fs.statSync(path.join(combinedDir, file)).mtime.toISOString();
    const nextToken = token ? (tokensByDay.get(`${brand}|${date}`) || []).find(t => t > token) : null;
    const atFor = new Map();
    const at = geo => {
      if (!atFor.has(geo)) atFor.set(geo, withRun(brand, geo, date, token ? runIdForSession(brand, geo, date, token, nextToken) : null, runTime));
      return atFor.get(geo);
    };

    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(path.join(combinedDir, file));

      const byGeo = new Map();

      wb.eachSheet(sheet => {
        if (sheet.name === 'Summary') return;
        const geo = sheet.name.replace(/-mobile$/, '');
        if (!byGeo.has(geo)) {
          byGeo.set(geo, { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0, specs: new Set() });
        }
        const agg = byGeo.get(geo);
        agg.total += Number(sheet.getRow(2).getCell(2).value) || 0;
        agg.passed += Number(sheet.getRow(3).getCell(2).value) || 0;
        agg.failed += Number(sheet.getRow(4).getCell(2).value) || 0;
        agg.skipped += Number(sheet.getRow(5).getCell(2).value) || 0;
        agg.flaky += Number(sheet.getRow(9).getCell(2).value) || 0;

        for (const row of extractTestRows(sheet)) {
          agg.specs.add(row.spec);
          const a = at(geo);
          tests.push({ date, brand, geo, spec: row.spec, testName: row.testName, status: row.status, device: deviceOfSheet(sheet.name), reportUrl: a.reportUrl, run: a.run, runTime: a.runTime, src: file });
        }
      });

      for (const [geo, agg] of byGeo) {
        const a = at(geo);
        reports.push({
          brand, geo, date, run: a.run, runTime: a.runTime, src: file,
          total: agg.total, passed: agg.passed, failed: agg.failed, skipped: agg.skipped, flaky: agg.flaky,
          specs: [...agg.specs].sort((a2, b) => a2.localeCompare(b)),
          reportUrl: a.reportUrl,
        });
      }
    } catch {
      // Skip a corrupt/partially-written workbook.
    }
  }

  return { reports, tests };
}

// What a human decided about each failing/flaky test in the GUI's Triage table
// ("a Jira ticket was created" / "this is a script problem"), saved per brand +
// run date under Test Reports/<brand>/_triage/<date>.json (written by
// gui/server.ts). Keyed `${geo}|${testName}`. A new run date never inherits an
// old decision, same scoping as known-issues.json. "ignored" ("Not an issue",
// e.g. a page removed on purpose) is also read since 2026-10-13: a brand whose
// failures are ALL marked that way shows as Healthy (see triageOfBrand).
function readTriageOutcomes(brand, date) {
  const file = path.join(ROOT, 'Test Reports', brand, '_triage', `${date}.json`);
  try {
    const found = JSON.parse(fs.readFileSync(file, 'utf8')).findings || {};
    const out = new Map();
    for (const [id, f] of Object.entries(found)) {
      if (f.outcome === 'ticket_created' && f.ticketKey) out.set(id, { outcome: f.outcome, ticketKey: f.ticketKey, ticketUrl: f.ticketUrl || null });
      else if (f.outcome === 'script_issue') out.set(id, { outcome: 'script_issue' });
      else if (f.outcome === 'ignored') out.set(id, { outcome: 'ignored' });
    }
    return out;
  } catch {
    return new Map();
  }
}

// Adds `triage` to each failed/flaky test that has a saved outcome.
function attachTriage(tests) {
  const cache = new Map();
  return tests.map(t => {
    if (t.status !== 'failed' && t.status !== 'flaky') return t;
    const k = `${t.brand}|${t.date}`;
    if (!cache.has(k)) cache.set(k, readTriageOutcomes(t.brand, t.date));
    // The workbook appends " (failed even after retry)" / " (passed after retry)"
    // to a retried test's name; the Triage store keys on the plain test title.
    const plainName = String(t.testName).replace(/ \((?:passed after retry|failed even after retry)\)$/, '');
    const hit = cache.get(k).get(`${t.geo}|${plainName}`);
    return hit ? { ...t, triage: hit } : t;
  });
}

const KNOWN_ISSUES = JSON.parse(fs.readFileSync(path.join(__dirname, 'known-issues.json'), 'utf8')).brands || {};

function buildBrandSummary(runs, tests = []) {
  const byBrand = new Map();
  for (const r of runs) {
    if (!byBrand.has(r.brand)) {
      byBrand.set(r.brand, { brand: r.brand, total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0, geos: new Set(), lastRunDate: null });
    }
    const agg = byBrand.get(r.brand);
    agg.total += r.total;
    agg.passed += r.passed;
    agg.failed += r.failed;
    agg.skipped += r.skipped;
    agg.flaky += r.flaky;
    agg.geos.add(r.geo);
    if (!agg.lastRunDate || r.date > agg.lastRunDate) agg.lastRunDate = r.date;
  }
  // Failing tests of this brand's latest run, and whether each has a saved outcome.
  const triageOfBrand = b => {
    const failing = tests.filter(t => t.brand === b.brand && t.date === b.lastRunDate && t.status === 'failed');
    const tickets = [...new Map(failing.filter(t => t.triage && t.triage.outcome === 'ticket_created')
      .map(t => [t.triage.ticketKey, { key: t.triage.ticketKey, url: t.triage.ticketUrl }])).values()];
    return {
      allTriaged: failing.length > 0 && failing.every(t => t.triage),
      allIgnored: failing.length > 0 && failing.every(t => t.triage && t.triage.outcome === 'ignored'),
      tickets,
    };
  };

  return [...byBrand.values()]
    .map(b => ({
      brand: b.brand,
      total: b.total,
      passed: b.passed,
      failed: b.failed,
      skipped: b.skipped,
      flaky: b.flaky,
      geoCount: b.geos.size,
      geos: [...b.geos].sort((a, b2) => a.localeCompare(b2)),
      lastRunDate: b.lastRunDate,
      // A flaky check passed in the end, so it counts towards the pass rate
      // (`passed` itself no longer includes it, see oneCountingRule).
      passRatePct: (b.passed + b.flaky + b.failed) > 0
        ? Math.round(((b.passed + b.flaky + b.skipped) / b.total) * 1000) / 10
        : 0,
      // Plain status for a non-technical reader, so nobody has to compare
      // Passed/Failed/Flaky columns themselves to know if a brand is OK:
      // any real failure means "issue" regardless of how small; flaky-only
      // (no hard failures, just an inconsistent result) is a lesser "watch"
      // state, not lumped in with a real failure. A failure gets calmed down
      // to "known-issue" ONLY when known-issues.json names this exact brand
      // AND its appliesToDate matches this brand's actual latest run date —
      // otherwise a stale note could quietly hide a genuinely new failure
      // that happens to land on the same brand later.
      // Beyond the manual known-issues.json list, a brand's failures also calm
      // down on their own once EVERY failing test in its latest run has a saved
      // Triage outcome: all script problems -> 'known-issue'; otherwise (some
      // have a Jira ticket) -> 'ticketed', which is still a real open bug, so it
      // is shown as such rather than hidden.
      status: (() => {
        if (b.failed > 0) {
          const known = KNOWN_ISSUES[b.brand];
          if (known && known.appliesToDate === b.lastRunDate) return 'known-issue';
          const t = triageOfBrand(b);
          if (t.allTriaged) {
            if (t.tickets.length > 0) return 'ticketed';
            return t.allIgnored ? 'healthy' : 'known-issue';
          }
          return 'issue';
        }
        return b.flaky > 0 ? 'watch' : 'healthy';
      })(),
      knownIssueNote: (() => {
        const known = KNOWN_ISSUES[b.brand];
        if (b.failed > 0 && known && known.appliesToDate === b.lastRunDate) return known.note;
        const t = b.failed > 0 ? triageOfBrand(b) : null;
        if (t && t.allIgnored && t.tickets.length === 0) return 'Failing checks reviewed and marked "Not an issue" (expected change on the site).';
        if (t && t.allTriaged && t.tickets.length === 0) return 'Marked as a test-script problem, not a real bug.';
        return null;
      })(),
      tickets: (() => {
        const t = b.failed > 0 ? triageOfBrand(b) : null;
        return t && t.allTriaged ? t.tickets : [];
      })(),
    }))
    .sort((a, b) => (b.lastRunDate || '').localeCompare(a.lastRunDate || ''));
}

// Two different scopes, on purpose:
//  - "brands" / the top stat cards are each brand's CURRENT state — its own
//    most-recent date, not summed across every date it's ever run — so the
//    overview reads as "how are we doing right now", not a growing pile of
//    stale numbers. A brand that isn't run today still shows its last real
//    result instead of vanishing.
//  - "days" (Run History) is the actual history: every run-day across every
//    brand, most recent first, so a past run stays visible and comparable
//    once a brand is re-tested later (capped to the last 30 days, same cap
//    the internal GUI's own /dashboard endpoint uses, so this doesn't grow
//    unbounded either).
// TARGET_DATE is no longer a hard filter — it's kept only so a caller can
// still ask "what did TODAY look like" via the CLI/env var if ever needed,
// but the snapshot itself always covers full history for Run History.
const TARGET_DATE = process.env.TARGET_DATE || require('../helpers/run-token.cjs').localDateToken();

function latestRunsPerBrand(allRuns) {
  const latestDateByBrand = new Map();
  for (const r of allRuns) {
    const cur = latestDateByBrand.get(r.brand);
    if (!cur || r.date > cur) latestDateByBrand.set(r.brand, r.date);
  }
  return allRuns.filter(r => r.date === latestDateByBrand.get(r.brand));
}

// The results page only ever shows brands someone has explicitly put in
// dashboard/release-scope.json (this month's real release cycle) — Test
// Reports/ on disk also holds ad hoc dev/investigation/bug-repro runs for
// brands that were never meant to appear on the results page, so scanning
// everything found there isn't safe to do unfiltered.
const RELEASE_SCOPE = JSON.parse(fs.readFileSync(path.join(__dirname, 'release-scope.json'), 'utf8'));
const SCOPED_BRANDS = new Set(RELEASE_SCOPE.brands);
const SINCE_DATE = RELEASE_SCOPE.sinceDate || '0000-00-00';
const inScope = r => SCOPED_BRANDS.has(r.brand) && r.date >= SINCE_DATE;

// One result per brand + country + day, from all of that day's runs: each
// check counts once, with its newest result (Reeve, 2026-12-10). A one-check
// re-run updates that check and leaves the rest of the day's checks as they
// were. When a run of the day has no test rows to go by (an old entry rebuilt
// from data.json), the newest run's own counts are used instead.
// The workbook's " (passed after retry)" / " (failed even after retry)" suffix
// is ignored when matching a check across runs.
const plainTestName = name => String(name).replace(/ \((?:passed after retry|failed even after retry)\)$/, '');

function latestResultPerCheck(runs, tests) {
  const testsByRun = new Map();
  for (const t of tests) {
    const k = runKey(t);
    if (!testsByRun.has(k)) testsByRun.set(k, []);
    testsByRun.get(k).push(t);
  }
  const byDay = new Map();
  for (const r of runs) {
    if (!byDay.has(dayKey(r))) byDay.set(dayKey(r), []);
    byDay.get(dayKey(r)).push(r);
  }
  const results = [];
  const effectiveTests = [];
  for (const dayRuns of byDay.values()) {
    dayRuns.sort((a, b) => String(a.runTime).localeCompare(String(b.runTime)));
    const newest = dayRuns[dayRuns.length - 1];
    const base = { brand: newest.brand, geo: newest.geo, date: newest.date, runs: dayRuns.length };
    const allHaveRows = dayRuns.every(r => (testsByRun.get(runKey(r)) || []).length > 0);
    // Two runs with no run id share one key, so their rows cannot be told apart.
    const idsUnique = new Set(dayRuns.map(runKey)).size === dayRuns.length;
    if (dayRuns.length === 1 || !allHaveRows || !idsUnique) {
      const { total, passed, failed, skipped, flaky, specs } = newest;
      results.push({ ...base, total, passed, failed, skipped, flaky, specs });
      effectiveTests.push(...(testsByRun.get(runKey(newest)) || []));
      continue;
    }
    // The desktop and mobile copies of a check share its name (one per sheet,
    // desktop first), so the nth row of that name in a run is the nth copy.
    // When every row of the day has a device, the two copies are told apart by
    // it; otherwise by order for all of them (desktop first). Never a mix: a
    // "|desktop" key and a "|0" key would read as two checks, and a re-run would
    // stop replacing the run before it (Cowork, PLAN.md 2026-12-10).
    const byDevice = dayRuns.every(r => testsByRun.get(runKey(r)).every(t => t.device));
    const byCheck = new Map();
    for (const r of dayRuns) {
      const seen = new Map();
      for (const t of testsByRun.get(runKey(r))) {
        const name = `${t.spec}|${plainTestName(t.testName)}${byDevice ? `|${t.device}` : ''}`;
        const n = seen.get(name) || 0;
        seen.set(name, n + 1);
        byCheck.set(`${name}|${n}`, t);
      }
    }
    const rows = [...byCheck.values()];
    const count = s => rows.filter(t => t.status === s).length;
    const flaky = count('flaky');
    results.push({
      ...base,
      total: rows.length, passed: count('passed'), failed: count('failed'), skipped: count('skipped'), flaky,
      specs: [...new Set(rows.map(t => t.spec))].sort((a, b) => a.localeCompare(b)),
    });
    effectiveTests.push(...rows);
  }
  return { results, effectiveTests };
}

// Where OneDrive actually holds each run. Runs uploaded before 2026-12-10 sit
// in the country folder itself, not in a run folder; an entry points there when
// the report found there is that same run. A run whose report is not in
// OneDrive (yet) gets no report link rather than a link to nothing; the upload
// rebuilds this file once it has copied the runs (helpers/onedrive-upload.cjs).
function pointAtStoredReports(runs, tests, dataDir) {
  if (!dataDir) return { runs, tests };
  const flatRunId = new Map();
  const flatIdOf = (brand, date, geo) => {
    const k = `${brand}|${date}|${geo}`;
    if (!flatRunId.has(k)) {
      let id = null;
      try {
        const p = path.join(dataDir, brand, date, geo, 'report.json');
        if (fs.existsSync(p)) id = runIdOfReport(JSON.parse(fs.readFileSync(p, 'utf8')));
      } catch { id = null; }
      flatRunId.set(k, id);
    }
    return flatRunId.get(k);
  };
  const urlOf = r => {
    if (!r.run) return r.reportUrl;
    const own = reportUrlFor(r.brand, r.date, r.geo, r.run);
    if (fs.existsSync(path.join(dataDir, ...own.split('/')))) return own;
    return flatIdOf(r.brand, r.date, r.geo) === r.run ? `${r.brand}/${r.date}/${r.geo}/report.json` : null;
  };
  const urls = new Map(runs.map(r => [runKey(r), urlOf(r)]));
  return {
    runs: runs.map(r => ({ ...r, reportUrl: urls.get(runKey(r)) })),
    tests: tests.map(t => (t.run && urls.has(runKey(t)) ? { ...t, reportUrl: urls.get(runKey(t)) } : t)),
  };
}

async function main() {
  if (process.env.PINNED_RUN_FILE) console.log('PINNED_RUN_FILE is no longer needed: every run is kept with its own entry.');
  const { reports: scannedRuns, tests: scannedTests } = await scanRunReports();

  // Build on top of what the shared OneDrive folder already holds instead of
  // only this machine's Test Reports/, so uploading from one laptop never
  // removes runs that were tested on another (MERGE_WITH_ONEDRIVE=0 turns this off).
  let merged = { runs: scannedRuns, tests: scannedTests };
  let dataDir = null;
  if (process.env.MERGE_WITH_ONEDRIVE !== '0') {
    const loaded = await loadOneDriveBase();
    dataDir = loaded.dir;
    const repaired = repairBase(loaded, dataDir);
    for (const line of repaired.log) console.log(line);
    merged = mergeWithOneDrive(repaired, { runs: scannedRuns, tests: scannedTests });
    console.log(`Merged with OneDrive (${loaded.source}): ${loaded.runs.length} run(s) in OneDrive + ${scannedRuns.length} on this machine -> ${merged.runs.length}.`);
  }
  merged = pointAtStoredReports(merged.runs.map(oneCountingRule), merged.tests, dataDir);
  const byNewest = (a, b) => b.date.localeCompare(a.date) || String(b.runTime || '').localeCompare(String(a.runTime || ''));
  const allRuns = merged.runs.filter(inScope).sort(byNewest);
  const runTimeOfRun = new Map(allRuns.map(r => [runKey(r), r.runTime]));
  const allTests = merged.tests.filter(inScope)
    .sort((a, b) => b.date.localeCompare(a.date) || String(runTimeOfRun.get(runKey(b)) || '').localeCompare(String(runTimeOfRun.get(runKey(a)) || '')));

  if (allRuns.length === 0) {
    console.log(`No runs found for release-scope brands (${[...SCOPED_BRANDS].join(', ')}) — writing an empty snapshot.`);
  }

  const { results: dayResults, effectiveTests } = latestResultPerCheck(allRuns, allTests);
  const currentResults = latestRunsPerBrand(dayResults);
  const currentDates = new Set(currentResults.map(r => r.date));
  const currentTests = attachTriage(allTests.filter(t => currentDates.has(t.date)));
  const currentEffectiveTests = attachTriage(effectiveTests.filter(t => currentDates.has(t.date)));

  const stats = currentResults.reduce(
    (acc, r) => {
      acc.totalRuns += 1;
      acc.totalPassed += r.passed;
      acc.totalFailed += r.failed;
      acc.totalFlaky += r.flaky;
      if (!acc.lastRunDate || r.date > acc.lastRunDate) acc.lastRunDate = r.date;
      return acc;
    },
    { totalRuns: 0, totalPassed: 0, totalFailed: 0, totalFlaky: 0, lastRunDate: null }
  );
  // Plain-language headline for a non-technical viewer: "of what we actually
  // ran, what fraction came back clean" — skipped tests aren't part of the
  // denominator since they were never executed, so they can't count for or
  // against health.
  const totalExecuted = stats.totalPassed + stats.totalFailed + stats.totalFlaky;
  stats.totalTests = totalExecuted;
  // A flaky check passed in the end, as in each brand's pass rate.
  stats.passRatePct = totalExecuted > 0 ? Math.round(((stats.totalPassed + stats.totalFlaky) / totalExecuted) * 1000) / 10 : null;

  // Run history: one entry per run. A day's totals count each check once
  // (latest result per check), so a re-run does not count twice.
  const byDate = new Map();
  for (const r of dayResults) {
    if (!byDate.has(r.date)) byDate.set(r.date, { date: r.date, passed: 0, failed: 0, flaky: 0, entries: [] });
    const day = byDate.get(r.date);
    day.passed += r.passed;
    day.failed += r.failed;
    day.flaky += r.flaky;
  }
  for (const r of allRuns) {
    byDate.get(r.date).entries.push({
      brand: r.brand, geo: r.geo, run: r.run || null, runTime: r.runTime, specs: r.specs,
      total: r.total, passed: r.passed, failed: r.failed, skipped: r.skipped || 0, flaky: r.flaky, reportUrl: r.reportUrl,
      ...(r.reportNotKept ? { reportNotKept: true } : {}),
    });
  }
  const days =[...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);

  const brands = buildBrandSummary(currentResults, currentEffectiveTests);

  const generatedAt = new Date().toISOString();
  // Every test row of each brand's latest day, every run. These rows used to
  // be cut at 500, which left runs looking incomplete once a day could hold
  // several runs (726 rows on 2026-12-10). Each row is ~200 bytes.
  const data = { generatedAt, targetDate: TARGET_DATE, stats, days, tests: currentTests, brands };

  const outDir = path.join(__dirname, 'public');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'data.json'), JSON.stringify(data));
  // Every run and test (not just each brand's latest) — copied to Data/history.json
  // on upload, so the next upload from any machine starts from it and nothing
  // already in OneDrive is lost.
  fs.writeFileSync(path.join(outDir, 'history.json'), JSON.stringify({ generatedAt, runs: allRuns, tests: allTests }));

  console.log(`Wrote ${path.join(outDir, 'data.json')} (brands scoped to each one's latest day; history covers up to 30 days)`);
  console.log(`  ${allRuns.length} run(s) in history; ${currentResults.length} current country result(s) across ${brands.length} brand(s); ${days.length} day(s).`);
  console.log(`  Brands: ${brands.map(b => `${b.brand} (${b.lastRunDate})`).join(', ')}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
