/**
 * Unit tests for clearing older run folders from this computer once they are
 * in OneDrive. Builds fake folders in the temp folder only.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts prune-local-runs
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { pruneLocalRuns } = require('../../scripts/prune-local-runs.cjs');

test.describe('clear older runs from this computer', () => {
  let tmp: string;
  let reports: string;
  let onedrive: string;
  const localDay = (brand: string, geo: string, date: string) => {
    const dir = path.join(reports, brand, geo, date, 'run-10-00-00', 'test-results');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'results.json'), '{}');
  };
  // A run in OneDrive; with media unless media is false (results only, like the
  // runs migrated before November 2026).
  const inOneDrive = (brand: string, geo: string, date: string, media = true) => {
    const dir = path.join(onedrive, brand, date, geo);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'report.json'), '{}');
    if (media) fs.writeFileSync(path.join(dir, 'a.webp'), 'x');
  };
  const exists = (...p: string[]) => fs.existsSync(path.join(reports, ...p));

  test.beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prune-local-test-'));
    reports = path.join(tmp, 'Test Reports');
    onedrive = path.join(tmp, 'Data');
    fs.mkdirSync(onedrive, { recursive: true });
  });
  test.afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  test('keeps the newest 3 runs per country; clears older runs that are in OneDrive', () => {
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25', '2026-12-01']) { localDay('SC', 'UK', d); inOneDrive('SC', 'UK', d); }
    fs.writeFileSync(path.join(reports, 'SC', 'UK', '2026-11-01.zip'), 'x');
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'] });
    expect(r.removed.map((x: { date: string }) => x.date).sort()).toEqual(['2026-11-01', '2026-11-10']);
    expect(exists('SC', 'UK', '2026-12-01')).toBe(true);
    expect(exists('SC', 'UK', '2026-11-25')).toBe(true);
    expect(exists('SC', 'UK', '2026-11-20')).toBe(true);
    expect(exists('SC', 'UK', '2026-11-10')).toBe(false);
    expect(exists('SC', 'UK', '2026-11-01.zip')).toBe(false);
  });

  test('never clears a day that is not in OneDrive, and lists it', () => {
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'ES', d);
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'] });
    expect(r.removed).toEqual([]);
    expect(r.notInOneDrive).toEqual(['SC ES 2026-11-01']);
    expect(exists('SC', 'ES', '2026-11-01')).toBe(true);
  });

  test('a OneDrive copy for another country does not count', () => {
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'IE', d);
    inOneDrive('SC', 'UK', '2026-11-01');
    expect(pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'] }).removed).toEqual([]);
  });

  test('dry run deletes nothing; other brands and "_" folders are untouched', () => {
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25']) { localDay('MC', 'ES', d); inOneDrive('MC', 'ES', d); localDay('SC', 'UK', d); inOneDrive('SC', 'UK', d); }
    fs.mkdirSync(path.join(reports, 'MC', '_blob-reports', '2026-01-01'), { recursive: true });
    const dry = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['MC'], dryRun: true });
    expect(dry.removed).toHaveLength(1);
    expect(exists('MC', 'ES', '2026-11-01')).toBe(true);
    pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['MC'] });
    expect(exists('MC', 'ES', '2026-11-01')).toBe(false);
    expect(exists('SC', 'UK', '2026-11-01')).toBe(true);
    expect(exists('MC', '_blob-reports', '2026-01-01')).toBe(true);
  });

  test('only the latest day\'s combined report is kept; an older one goes once OneDrive has that day', () => {
    localDay('SC', 'UK', '2026-11-20');
    const blob = (name: string) => { fs.mkdirSync(path.join(reports, 'SC', '_blob-reports', name, 'data'), { recursive: true }); fs.writeFileSync(path.join(reports, 'SC', '_blob-reports', name, 'data', 'x.zip'), 'zz'); };
    blob('2026-11-01-merged-html-report'); blob('2026-11-01'); blob('_merge-input-2026-11-01');
    blob('2026-11-10-merged-html-report'); blob('2026-11-20-merged-html-report');
    fs.mkdirSync(path.join(onedrive, 'SC', '2026-11-01'), { recursive: true });
    fs.writeFileSync(path.join(onedrive, 'SC', '2026-11-01', 'report.json'), '{}');
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'] });
    expect(exists('SC', '_blob-reports', '2026-11-01-merged-html-report')).toBe(false);
    expect(exists('SC', '_blob-reports', '2026-11-01')).toBe(false);
    expect(exists('SC', '_blob-reports', '_merge-input-2026-11-01')).toBe(false);
    // 11-10 is not in OneDrive: kept and listed. 11-20 is the latest: kept.
    expect(r.notInOneDrive).toContain('SC combined report 2026-11-10');
    expect(exists('SC', '_blob-reports', '2026-11-10-merged-html-report')).toBe(true);
    expect(exists('SC', '_blob-reports', '2026-11-20-merged-html-report')).toBe(true);
  });

  test('keeps a run whose only screenshots and recordings are on this computer', () => {
    // One OneDrive run (results only, like the pre-November migration) among the
    // newest 3 in OneDrive, but older than the newest 3 on this computer.
    for (const d of ['2026-08-24', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'IE', d);
    inOneDrive('SC', 'IE', '2026-08-24', false);
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'] });
    expect(r.removed).toEqual([]);
    expect(r.onlyMediaCopy).toEqual(['SC IE 2026-08-24']);
    expect(exists('SC', 'IE', '2026-08-24')).toBe(true);
  });

  test('a results-only run that is NOT among the newest 3 in OneDrive can go (its media is past the keep rule anyway)', () => {
    for (const d of ['2026-08-24', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'IE', d);
    inOneDrive('SC', 'IE', '2026-08-24', false);
    for (const d of ['2026-11-10', '2026-11-20', '2026-11-25']) inOneDrive('SC', 'IE', d);
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'] });
    expect(r.removed.map((x: { date: string }) => x.date)).toEqual(['2026-08-24']);
  });

  test('an older combined report is kept only when it would be the last copy of a country\'s media', () => {
    const blob = (name: string) => fs.mkdirSync(path.join(reports, 'SC', '_blob-reports', name), { recursive: true });
    blob('2026-08-24-merged-html-report'); blob('2026-11-25-merged-html-report');
    // IE 08-24: results-only in OneDrive, and its run folder is gone from this computer -> combined report is the last copy.
    inOneDrive('SC', 'IE', '2026-08-24', false);
    let r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], dryRun: true });
    expect(r.onlyMediaCopy).toContain('SC combined report 2026-08-24');
    // Once the IE run folder is on this computer (and kept), it holds the same media -> combined report can go.
    localDay('SC', 'IE', '2026-08-24');
    r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'] });
    expect(exists('SC', 'IE', '2026-08-24')).toBe(true);
    expect(exists('SC', '_blob-reports', '2026-08-24-merged-html-report')).toBe(false);
  });

  test('refuses to run without a OneDrive folder', () => {
    localDay('SC', 'UK', '2026-11-01');
    expect(() => pruneLocalRuns({ root: reports, oneDriveDir: path.join(tmp, 'missing'), brands: ['SC'] })).toThrow(/nothing on this computer was cleared/);
  });
});
