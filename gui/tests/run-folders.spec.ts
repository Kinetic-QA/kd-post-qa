/**
 * Unit tests for which run folders count as finished runs (helpers/run-folders.cjs).
 * Builds a fake Test Reports/ folder in the temp folder.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts run-folders
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { finishedRuns, findRunFolder } = require('../../helpers/run-folders.cjs');

function makeRun(root: string, run: string, stats: Record<string, number> | null): void {
  const dir = path.join(root, 'LP', 'ES', '2026-12-10', run, 'test-results');
  fs.mkdirSync(dir, { recursive: true });
  if (stats) fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ suites: [], stats: { startTime: '2026-12-10T06:45:13.496Z', ...stats } }));
}

test.describe('finished runs', () => {
  let root: string;
  test.beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'run-folders-test-')); });
  test.afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  test('a run stopped before any test ran is not a finished run', () => {
    makeRun(root, 'run-14-45-13', { expected: 0, skipped: 0, unexpected: 0, flaky: 0 }); // aborted start
    makeRun(root, 'run-14-45-56', { expected: 41, skipped: 12, unexpected: 0, flaky: 1 });
    makeRun(root, 'run-15-00-00', null); // still running: no results.json yet
    expect(finishedRuns(root, 'LP', 'ES', '2026-12-10')).toEqual(['run-14-45-56']);
  });

  test('a run where every test failed or was skipped still counts', () => {
    makeRun(root, 'run-10-00-00', { expected: 0, skipped: 0, unexpected: 3, flaky: 0 });
    makeRun(root, 'run-11-00-00', { expected: 0, skipped: 5, unexpected: 0, flaky: 0 });
    expect(finishedRuns(root, 'LP', 'ES', '2026-12-10')).toEqual(['run-10-00-00', 'run-11-00-00']);
  });

  test('the newest run is never an aborted start made after it', () => {
    makeRun(root, 'run-14-45-56', { expected: 54, skipped: 0, unexpected: 0, flaky: 0 });
    makeRun(root, 'run-16-00-00', { expected: 0, skipped: 0, unexpected: 0, flaky: 0 });
    // Make the aborted start the most recently changed folder.
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(path.join(root, 'LP', 'ES', '2026-12-10', 'run-16-00-00'), later, later);
    expect(path.basename(findRunFolder(root, 'LP', 'ES', '2026-12-10', null))).toBe('run-14-45-56');
  });
});
