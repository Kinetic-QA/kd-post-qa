/**
 * Unit tests for copying a run's Excel workbooks to OneDrive
 * ("Excel Reports/<date>/" beside "Data"). Temp folders only.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts onedrive-excel
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { uploadExcelReports, excelInOneDrive } = require('../../helpers/onedrive-excel.cjs');

test.describe('Excel workbooks to OneDrive', () => {
  let tmp: string;
  let combined: string;
  let dataDir: string;
  const book = (name: string, body = 'xlsx') => fs.writeFileSync(path.join(combined, name), body);
  const inOneDrive = (date: string, name: string) => fs.existsSync(path.join(tmp, 'Excel Reports', date, name));

  test.beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'onedrive-excel-test-'));
    combined = path.join(tmp, 'combined-reports');
    dataDir = path.join(tmp, 'Data');
    fs.mkdirSync(combined, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });
  });
  test.afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  test('pinned: copies only the reviewed workbook, into its date folder beside Data', () => {
    book('SC-2026-12-09-10-00-00.xlsx');
    book('SC-2026-12-09-11-00-00.xlsx');
    const r = uploadExcelReports({ brand: 'SC', date: '2026-12-09', dataDir, pinned: 'SC-2026-12-09-11-00-00', dir: combined });
    expect(r.files.map((f: string) => path.basename(f))).toEqual(['SC-2026-12-09-11-00-00.xlsx']);
    expect(inOneDrive('2026-12-09', 'SC-2026-12-09-11-00-00.xlsx')).toBe(true);
    expect(inOneDrive('2026-12-09', 'SC-2026-12-09-10-00-00.xlsx')).toBe(false);
    expect(excelInOneDrive(path.join(combined, 'SC-2026-12-09-11-00-00.xlsx'), dataDir)).toBe(true);
  });

  test('unpinned: copies every workbook of that brand and date, nothing else', () => {
    book('SC-2026-12-09-10-00-00.xlsx');
    book('SC-2026-12-09-11-00-00.xlsx');
    book('SC-2026-12-08-10-00-00.xlsx');
    book('MC-2026-12-09-10-00-00.xlsx');
    const r = uploadExcelReports({ brand: 'SC', date: '2026-12-09', dataDir, dir: combined });
    expect(r.files).toHaveLength(2);
    expect(fs.readdirSync(path.join(tmp, 'Excel Reports', '2026-12-09')).sort()).toEqual(['SC-2026-12-09-10-00-00.xlsx', 'SC-2026-12-09-11-00-00.xlsx']);
  });

  test('no workbook: says so and copies nothing', () => {
    const r = uploadExcelReports({ brand: 'SC', date: '2026-12-09', dataDir, dir: combined });
    expect(r.dest).toBeNull();
    expect(r.log[0]).toMatch(/no workbook found/);
    expect(fs.existsSync(path.join(tmp, 'Excel Reports'))).toBe(false);
  });
});
