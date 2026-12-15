// Copies the Excel workbooks of a run to the shared OneDrive folder, next to
// the results data, organised by date (Reeve, 2026-12-09):
//
//   QA Automated Regression/Excel Reports/<date>/<workbook>.xlsx
//
// "Excel Reports" sits beside "Data" (ONEDRIVE_QA_DIR points at Data). A
// workbook with the same name is replaced. The STAGING copy writes to a
// throwaway folder in the system temp folder instead (helpers/onedrive-upload.cjs).
//
// Which workbooks: the GUI pins the one it reviewed (EXCEL_REPORT_FILE, a
// combined-reports/<BRAND>-<date>-HH-MM-SS.xlsx name); without a pin ("Done
// Today's test") every combined-reports/<BRAND>-<date>-*.xlsx of that brand +
// date goes.
//
// The local copy stays for now: the GUI's Dashboard, Review, Triage and Earlier
// Runs read it. scripts/prune-local-runs.cjs clears it later, together with the
// run folders, once it is in OneDrive.
//
// Usage (one-off back-fill of every workbook already on this computer):
//   node helpers/onedrive-excel.cjs --all [--dry-run]

const fs = require('fs');
const path = require('path');
const { ROOT } = require('./staging.cjs');

const COMBINED_DIR = path.join(ROOT, 'combined-reports');
const DATE_IN_NAME = /(\d{4}-\d{2}-\d{2})/;

function excelReportsDir(dataDir) {
  return path.join(path.dirname(dataDir), 'Excel Reports');
}

// The workbooks of one brand + date, or just the pinned one.
function workbooksFor(brand, date, pinned = null, dir = COMBINED_DIR) {
  if (!fs.existsSync(dir)) return [];
  if (pinned) {
    const file = path.join(dir, `${pinned}.xlsx`);
    return fs.existsSync(file) ? [file] : [];
  }
  const prefix = `${brand}-${date}-`.toLowerCase();
  return fs.readdirSync(dir)
    .filter(n => n.toLowerCase().endsWith('.xlsx') && n.toLowerCase().startsWith(prefix))
    .map(n => path.join(dir, n));
}

function copyWorkbooks(files, date, dataDir) {
  const dest = path.join(excelReportsDir(dataDir), date);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of files) fs.copyFileSync(f, path.join(dest, path.basename(f)));
  return dest;
}

/**
 * @returns {{ log: string[], dest: string|null, files: string[] }}
 */
function uploadExcelReports({ brand, date, dataDir, pinned = null, dir = COMBINED_DIR }) {
  const files = workbooksFor(brand, date, pinned, dir);
  if (files.length === 0) {
    return { log: [`Excel: no workbook found for ${brand} ${date}${pinned ? ` (${pinned}.xlsx)` : ''}, so none was copied to OneDrive.`], dest: null, files };
  }
  const dest = copyWorkbooks(files, date, dataDir);
  return { log: [`Excel: copied ${files.map(f => path.basename(f)).join(', ')} to ${dest}`], dest, files };
}

// Is this local workbook already in OneDrive (same name, same size)?
function excelInOneDrive(file, dataDir) {
  const m = path.basename(file).match(DATE_IN_NAME);
  if (!m) return false;
  const copy = path.join(excelReportsDir(dataDir), m[1], path.basename(file));
  try {
    return fs.statSync(copy).size === fs.statSync(file).size;
  } catch {
    return false;
  }
}

function backfillAll({ dataDir, dryRun, dir = COMBINED_DIR }) {
  const log = [];
  if (!fs.existsSync(dir)) return ['No combined-reports folder on this computer.'];
  const byDate = new Map();
  const skipped = [];
  for (const n of fs.readdirSync(dir).filter(n => n.toLowerCase().endsWith('.xlsx'))) {
    const m = n.match(DATE_IN_NAME);
    if (!m) { skipped.push(n); continue; }
    if (!byDate.has(m[1])) byDate.set(m[1], []);
    byDate.get(m[1]).push(path.join(dir, n));
  }
  let count = 0;
  for (const [date, files] of [...byDate].sort()) {
    count += files.length;
    if (dryRun) log.push(`${date}: would copy ${files.length} workbook(s)`);
    else log.push(`${date}: copied ${files.length} workbook(s) to ${copyWorkbooks(files, date, dataDir)}`);
  }
  if (skipped.length) log.push(`No date in the name, left alone: ${skipped.join(', ')}`);
  log.push(`${dryRun ? 'Would copy' : 'Copied'} ${count} workbook(s) across ${byDate.size} date(s) to ${excelReportsDir(dataDir)}`);
  return log;
}

module.exports = { uploadExcelReports, excelInOneDrive, excelReportsDir, workbooksFor };

if (require.main === module) {
  try {
    require('dotenv').config({ path: path.join(ROOT, '.env'), quiet: true });
    if (!process.argv.includes('--all')) throw new Error('Usage: node helpers/onedrive-excel.cjs --all [--dry-run]');
    const { oneDriveDataDir } = require('./onedrive-upload.cjs');
    const { dir } = oneDriveDataDir();
    for (const line of backfillAll({ dataDir: dir, dryRun: process.argv.includes('--dry-run') })) console.log(line);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
