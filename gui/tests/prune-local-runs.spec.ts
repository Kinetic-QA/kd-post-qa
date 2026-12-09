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

const TODAY = '2026-12-08';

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
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY });
    expect(r.removed.map((x: { date: string }) => x.date).sort()).toEqual(['2026-11-01', '2026-11-10']);
    expect(exists('SC', 'UK', '2026-12-01')).toBe(true);
    expect(exists('SC', 'UK', '2026-11-25')).toBe(true);
    expect(exists('SC', 'UK', '2026-11-20')).toBe(true);
    expect(exists('SC', 'UK', '2026-11-10')).toBe(false);
    expect(exists('SC', 'UK', '2026-11-01.zip')).toBe(false);
  });

  test('never clears a day that is not in OneDrive, and lists it', () => {
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'ES', d);
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY });
    expect(r.removed).toEqual([]);
    expect(r.notInOneDrive).toEqual(['SC ES 2026-11-01']);
    expect(exists('SC', 'ES', '2026-11-01')).toBe(true);
  });

  test('a OneDrive copy for another country does not count', () => {
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'IE', d);
    inOneDrive('SC', 'UK', '2026-11-01');
    expect(pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY }).removed).toEqual([]);
  });

  test('dry run deletes nothing; other brands and "_" folders are untouched', () => {
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25']) { localDay('MC', 'ES', d); inOneDrive('MC', 'ES', d); localDay('SC', 'UK', d); inOneDrive('SC', 'UK', d); }
    fs.mkdirSync(path.join(reports, 'MC', '_blob-reports', '2026-01-01'), { recursive: true });
    const dry = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['MC'], dryRun: true, today: TODAY });
    expect(dry.removed).toHaveLength(1);
    expect(exists('MC', 'ES', '2026-11-01')).toBe(true);
    pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['MC'], today: TODAY });
    expect(exists('MC', 'ES', '2026-11-01')).toBe(false);
    expect(exists('SC', 'UK', '2026-11-01')).toBe(true);
    expect(exists('MC', '_blob-reports', '2026-01-01')).toBe(true);
  });

  test('old combined reports go once OneDrive has that day, the latest day included (no longer made)', () => {
    localDay('SC', 'UK', '2026-11-20');
    const blob = (name: string) => { fs.mkdirSync(path.join(reports, 'SC', '_blob-reports', name, 'data'), { recursive: true }); fs.writeFileSync(path.join(reports, 'SC', '_blob-reports', name, 'data', 'x.zip'), 'zz'); };
    blob('2026-11-01-merged-html-report'); blob('2026-11-01'); blob('_merge-input-2026-11-01');
    blob('2026-11-10-merged-html-report'); blob('2026-11-20-merged-html-report');
    fs.mkdirSync(path.join(onedrive, 'SC', '2026-11-01'), { recursive: true });
    fs.writeFileSync(path.join(onedrive, 'SC', '2026-11-01', 'report.json'), '{}');
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY });
    expect(exists('SC', '_blob-reports', '2026-11-01-merged-html-report')).toBe(false);
    expect(exists('SC', '_blob-reports', '2026-11-01')).toBe(false);
    expect(exists('SC', '_blob-reports', '_merge-input-2026-11-01')).toBe(false);
    // 11-10 and 11-20 are not in OneDrive: kept and listed.
    expect(r.notInOneDrive).toContain('SC combined report 2026-11-10');
    expect(r.notInOneDrive).toContain('SC combined report 2026-11-20');
    expect(exists('SC', '_blob-reports', '2026-11-10-merged-html-report')).toBe(true);
    // Once OneDrive has the latest day too, it goes like any other.
    inOneDrive('SC', 'UK', '2026-11-20');
    pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY });
    expect(exists('SC', '_blob-reports', '2026-11-20-merged-html-report')).toBe(false);
  });

  test('Excel workbooks: newest dates stay, older ones go only when OneDrive has the same file', () => {
    localDay('SC', 'UK', '2026-12-01');
    const combined = path.join(tmp, 'combined-reports');
    fs.mkdirSync(combined, { recursive: true });
    const book = (name: string, body = 'xlsx') => fs.writeFileSync(path.join(combined, name), body);
    const inExcelReports = (date: string, name: string, body = 'xlsx') => {
      const dir = path.join(tmp, 'Excel Reports', date);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), body);
    };
    for (const d of ['2026-11-01', '2026-11-10', '2026-11-20', '2026-11-25']) book(`SC-${d}-10-00-00.xlsx`);
    book('SC-2026-11-25-12-30-00.xlsx');
    book('MC-2026-11-01-10-00-00.xlsx');
    book('sc-combined-2026-08-12.xlsx');
    inExcelReports('2026-11-01', 'SC-2026-11-01-10-00-00.xlsx');
    inExcelReports('2026-11-10', 'SC-2026-11-10-10-00-00.xlsx', 'different size');
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], keep: 2, today: TODAY });
    const ex = (n: string) => fs.existsSync(path.join(combined, n));
    // In OneDrive with the same size: cleared.
    expect(ex('SC-2026-11-01-10-00-00.xlsx')).toBe(false);
    // OneDrive copy differs, or no copy: kept and listed.
    expect(ex('SC-2026-11-10-10-00-00.xlsx')).toBe(true);
    expect(r.notInOneDrive).toContain('SC workbook SC-2026-11-10-10-00-00.xlsx');
    // Newest 2 dates (both 11-25 workbooks count as one date) stay.
    expect(ex('SC-2026-11-20-10-00-00.xlsx')).toBe(true);
    expect(ex('SC-2026-11-25-10-00-00.xlsx')).toBe(true);
    expect(ex('SC-2026-11-25-12-30-00.xlsx')).toBe(true);
    // Another brand and old-style names are left alone.
    expect(ex('MC-2026-11-01-10-00-00.xlsx')).toBe(true);
    expect(ex('sc-combined-2026-08-12.xlsx')).toBe(true);
  });

  test('keeps a run whose only screenshots and recordings are on this computer', () => {
    // One OneDrive run (results only, like the pre-November migration) among the
    // newest 3 in OneDrive, but older than the newest 3 on this computer.
    for (const d of ['2026-08-24', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'IE', d);
    inOneDrive('SC', 'IE', '2026-08-24', false);
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY });
    expect(r.removed).toEqual([]);
    expect(r.onlyMediaCopy).toEqual(['SC IE 2026-08-24']);
    expect(exists('SC', 'IE', '2026-08-24')).toBe(true);
  });

  test('a results-only run that is NOT among the newest 3 in OneDrive can go (its media is past the keep rule anyway)', () => {
    for (const d of ['2026-08-24', '2026-11-10', '2026-11-20', '2026-11-25']) localDay('SC', 'IE', d);
    inOneDrive('SC', 'IE', '2026-08-24', false);
    for (const d of ['2026-11-10', '2026-11-20', '2026-11-25']) inOneDrive('SC', 'IE', d);
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY });
    expect(r.removed.map((x: { date: string }) => x.date)).toEqual(['2026-08-24']);
  });

  test('an older combined report is kept only when it would be the last copy of a country\'s media', () => {
    const blob = (name: string) => fs.mkdirSync(path.join(reports, 'SC', '_blob-reports', name), { recursive: true });
    blob('2026-08-24-merged-html-report'); blob('2026-11-25-merged-html-report');
    // IE 08-24: results-only in OneDrive, and its run folder is gone from this computer -> combined report is the last copy.
    inOneDrive('SC', 'IE', '2026-08-24', false);
    let r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], dryRun: true, today: TODAY });
    expect(r.onlyMediaCopy).toContain('SC combined report 2026-08-24');
    // Once the IE run folder is on this computer (and kept), it holds the same media -> combined report can go.
    localDay('SC', 'IE', '2026-08-24');
    r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY });
    expect(exists('SC', 'IE', '2026-08-24')).toBe(true);
    expect(exists('SC', '_blob-reports', '2026-08-24-merged-html-report')).toBe(false);
  });

  test('keeps a results-only run that is 90 days old or newer, even when not among the newest 3', () => {
    // MC AB 2026-09-29 (70 days old): four runs in OneDrive, results only.
    for (const d of ['2026-09-29', '2026-10-08', '2026-10-09', '2026-10-13']) { localDay('MC', 'AB', d); inOneDrive('MC', 'AB', d, false); }
    const r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['MC'], today: TODAY });
    expect(r.removed).toEqual([]);
    expect(r.onlyMediaCopy).toEqual(['MC AB 2026-09-29']);
    // 91 days later the same run is past the keep rule and can go.
    const later = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['MC'], today: '2026-12-29', dryRun: true });
    expect(later.removed.map((x: { date: string }) => x.date)).toEqual(['2026-09-29']);
  });

  test('keeps a results-only run pinned in OneDrive (keep.txt or .keep), whatever its age', () => {
    for (const d of ['2026-08-12', '2026-11-10', '2026-11-20', '2026-11-25']) { localDay('SC', 'UK', d); inOneDrive('SC', 'UK', d, d !== '2026-08-12'); }
    fs.writeFileSync(path.join(onedrive, 'SC', '2026-08-12', 'UK', 'keep.txt'), 'SC first live release baseline');
    const blob = (name: string) => fs.mkdirSync(path.join(reports, 'SC', '_blob-reports', name), { recursive: true });
    blob('2026-08-12-merged-html-report'); blob('2026-11-25-merged-html-report');
    let r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY, dryRun: true });
    const ukGone = (res: { removed: Array<{ geo: string; date: string }> }) => res.removed.filter(x => x.geo === 'UK').map(x => x.date);
    expect(ukGone(r)).not.toContain('2026-08-12');
    expect(r.onlyMediaCopy).toContain('SC UK 2026-08-12');
    // The pinned run folder stays and holds the same media, so the day's combined report can go.
    expect(r.removed.some((x: { geo: string; date: string }) => x.geo === 'combined report' && x.date === '2026-08-12')).toBe(true);
    // Without the pin it is past the keep rule (118 days, not among the newest 3) and goes.
    fs.rmSync(path.join(onedrive, 'SC', '2026-08-12', 'UK', 'keep.txt'));
    fs.writeFileSync(path.join(onedrive, 'SC', '2026-08-12', 'UK', '.keep'), 'old-style pin');
    r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY, dryRun: true });
    expect(r.onlyMediaCopy).toContain('SC UK 2026-08-12');
    fs.rmSync(path.join(onedrive, 'SC', '2026-08-12', 'UK', '.keep'));
    r = pruneLocalRuns({ root: reports, oneDriveDir: onedrive, brands: ['SC'], today: TODAY, dryRun: true });
    expect(ukGone(r)).toContain('2026-08-12');
  });

  test('refuses to run without a OneDrive folder', () => {
    localDay('SC', 'UK', '2026-11-01');
    expect(() => pruneLocalRuns({ root: reports, oneDriveDir: path.join(tmp, 'missing'), brands: ['SC'] })).toThrow(/nothing on this computer was cleared/);
  });
});
