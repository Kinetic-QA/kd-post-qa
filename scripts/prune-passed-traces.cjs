// Removes the recorded browser trace (trace.zip) of every test that PASSED or
// was SKIPPED, for one brand + date, after that run has been uploaded.
// Agreed 2026-12-04 (PLAN.md retention): traces are ~88% of a run's size, are
// never shown on the results page, and are only opened when a test fails.
// So a FAILED or FLAKY test keeps all of its traces; everything else in the
// run folder (screenshots, recordings, results, reports) stays, so Review,
// Triage and Earlier Runs keep working for past runs.
//
// Each trace exists twice on disk: in run-*/test-results/<test>/trace.zip and
// as a copy inside the HTML report (report-*/data/<sha1 of the file>.zip).
// Both copies are removed.
//
// Usage:
//   node scripts/prune-passed-traces.cjs --brand MC --date 2026-11-23 [--dry-run] [--root "Test Reports"]
// Also used by the GUI Upload button and upload-todays-results.cjs.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KEEP_OUTCOMES = new Set(['unexpected', 'flaky']); // failed, or failed then passed on retry

const normSlashes = p => String(p).replace(/\\/g, '/');

function resolveAttachment(p, testResultsDir) {
  const norm = normSlashes(p);
  const i = norm.lastIndexOf('/test-results/');
  if (i >= 0) {
    const local = path.join(testResultsDir, norm.slice(i + '/test-results/'.length));
    if (fs.existsSync(local)) return local;
  }
  return fs.existsSync(norm) ? norm : null;
}

function sha1File(file) {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}

function tracesToPrune(results, testResultsDir) {
  const files = [];
  const walk = suite => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        if (KEEP_OUTCOMES.has(test.status)) continue;
        for (const result of test.results ?? []) {
          for (const att of result.attachments ?? []) {
            if (att.name !== 'trace' || !att.path) continue;
            const file = resolveAttachment(att.path, testResultsDir);
            if (file) files.push(file);
          }
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const s of results.suites ?? []) walk(s);
  return files;
}

function prunePassedTraces({ root = path.join(process.cwd(), 'Test Reports'), brand, date, dryRun = false }) {
  const log = [];
  let count = 0;
  let bytes = 0;
  const brandDir = path.join(root, brand);
  if (!fs.existsSync(brandDir)) return { count, bytes, log: [`No folder for ${brand}`] };

  for (const geo of fs.readdirSync(brandDir, { withFileTypes: true })) {
    if (!geo.isDirectory() || geo.name.startsWith('_')) continue;
    const dayDir = path.join(brandDir, geo.name, date);
    if (!fs.existsSync(dayDir)) continue;
    const reportDataDirs = fs.readdirSync(dayDir, { withFileTypes: true })
      .filter(e => e.isDirectory() && /^report-\d+$/.test(e.name))
      .map(e => path.join(dayDir, e.name, 'data'))
      .filter(d => fs.existsSync(d));

    for (const run of fs.readdirSync(dayDir, { withFileTypes: true })) {
      if (!run.isDirectory() || !/^run-/.test(run.name)) continue;
      const testResultsDir = path.join(dayDir, run.name, 'test-results');
      const resultsPath = path.join(testResultsDir, 'results.json');
      if (!fs.existsSync(resultsPath)) continue;
      let results;
      try { results = JSON.parse(fs.readFileSync(resultsPath, 'utf8')); } catch {
        log.push(`Skipped ${geo.name}/${run.name}: results.json could not be read`);
        continue;
      }
      let runCount = 0;
      let runBytes = 0;
      for (const trace of tracesToPrune(results, testResultsDir)) {
        // The HTML report's copy is named by the file's SHA-1 — find it before
        // the original is gone.
        const copies = reportDataDirs.map(d => path.join(d, `${sha1File(trace)}.zip`)).filter(f => fs.existsSync(f));
        for (const f of [trace, ...copies]) {
          runBytes += fs.statSync(f).size;
          runCount++;
          if (!dryRun) fs.unlinkSync(f);
        }
      }
      if (runCount > 0) log.push(`${geo.name}/${date}/${run.name}: ${dryRun ? 'would remove' : 'removed'} ${runCount} trace file(s), ${(runBytes / 1024 / 1024 / 1024).toFixed(2)} GB`);
      count += runCount;
      bytes += runBytes;
    }
  }
  log.push(`${brand} ${date}: ${dryRun ? 'would free' : 'freed'} ${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB (${count} trace files of passed/skipped tests). Failed and flaky tests keep theirs.`);
  return { count, bytes, log };
}

module.exports = { prunePassedTraces };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const get = k => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  const brand = get('brand');
  const date = get('date');
  if (!brand || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) {
    console.error('Usage: node scripts/prune-passed-traces.cjs --brand MC --date 2026-11-23 [--dry-run] [--root "Test Reports"]');
    process.exit(1);
  }
  const { log } = prunePassedTraces({ root: get('root') ? path.resolve(get('root')) : undefined, brand, date, dryRun: argv.includes('--dry-run') });
  for (const line of log) console.log(line);
}
