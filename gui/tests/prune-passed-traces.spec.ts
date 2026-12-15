/**
 * Clearing the traces of passed/skipped tests, in both run-folder layouts.
 * Builds fake runs in the temp folder only.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts prune-passed-traces
 */
import { test, expect } from '@playwright/test';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { prunePassedTraces, prunePassedTracesAll } = require('../../scripts/prune-passed-traces.cjs');

test.describe('clear passed/skipped traces', () => {
  let root: string;
  test.beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'traces-test-')); });
  test.afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  // One passed and one failed test, each with a trace, plus the HTML report's
  // copy of each trace (named by its SHA-1) and the brand's combined report copy.
  const makeRun = (testResultsDir: string, reportDir: string, blobDataDir: string) => {
    const traces: Record<string, string> = {};
    const specs = ['passed', 'unexpected'].map((status, i) => {
      const dir = path.join(testResultsDir, `t${i}`);
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, 'trace.zip');
      fs.writeFileSync(file, `trace-${status}-${testResultsDir}`);
      traces[status] = file;
      const sha = crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
      for (const d of [path.join(reportDir, 'data'), blobDataDir]) { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, `${sha}.zip`), fs.readFileSync(file)); }
      return { tests: [{ status, results: [{ attachments: [{ name: 'trace', path: `C:/elsewhere/test-results/t${i}/trace.zip` }] }] }] };
    });
    fs.writeFileSync(path.join(testResultsDir, 'results.json'), JSON.stringify({ suites: [{ specs }] }));
    return traces;
  };
  const zips = (d: string) => (fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.zip')).length : 0);

  test('older layout (<date>/test-results): passed trace and its copies go, failed trace stays', () => {
    const day = path.join(root, 'LP', 'UK', '2026-08-27');
    const blob = path.join(root, 'LP', '_blob-reports', '2026-08-27-merged-html-report', 'data');
    const t = makeRun(path.join(day, 'test-results'), path.join(day, 'report-9440'), blob);
    const r = prunePassedTraces({ root, brand: 'LP', date: '2026-08-27' });
    expect(r.count).toBe(3); // original + HTML report copy + combined report copy
    expect(fs.existsSync(t.passed)).toBe(false);
    expect(fs.existsSync(t.unexpected)).toBe(true);
    expect(zips(path.join(day, 'report-9440', 'data'))).toBe(1);
    expect(zips(blob)).toBe(1);
  });

  test('newer layout (run-HH-MM-SS/test-results) still works, and --all covers both', () => {
    const day = path.join(root, 'SC', 'UK', '2026-12-04');
    makeRun(path.join(day, 'run-18-23-27', 'test-results'), path.join(day, 'report-9375'), path.join(root, 'SC', '_blob-reports', '2026-12-04-merged-html-report', 'data'));
    const old = path.join(root, 'SC', 'UK', '2026-08-12');
    makeRun(path.join(old, 'test-results'), path.join(old, 'report-9001'), path.join(root, 'SC', '_blob-reports', '2026-08-12-merged-html-report', 'data'));
    const dry = prunePassedTracesAll({ root, dryRun: true });
    expect(dry.count).toBe(6);
    expect(zips(path.join(day, 'report-9375', 'data'))).toBe(2); // dry run deleted nothing
    const real = prunePassedTracesAll({ root });
    expect(real.count).toBe(6);
    expect(prunePassedTracesAll({ root, dryRun: true }).count).toBe(0); // safe to run again
  });
});
