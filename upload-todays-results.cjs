// Auto-upload for the "Done Today's test" trigger (see CLAUDE.md).
// Scans Test Reports/<brand>/<geo>/<date>/ for whichever brand(s) have a
// folder dated today, rebuilds the dashboard's data.json, then uploads each
// detected brand to the shared OneDrive folder the QA Automated Regression
// page reads (helpers/onedrive-upload.cjs) — the same thing the GUI's
// "Upload to OneDrive" button does, for every brand touched today at once.
//
// Usage:
//   node upload-todays-results.cjs                  (today's date)
//   TEST_DATE=2026-09-10 node upload-todays-results.cjs   (a specific date)
//   --keep-traces   don't clear passed/skipped tests' traces afterwards
//   --keep-local    don't clear older day folders (already in OneDrive) from this computer
//
// From the STAGING copy the files go to a throwaway temp folder instead of the
// shared one, and traces are only reported, never removed.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
// ONEDRIVE_QA_DIR (where the shared OneDrive folder is synced) lives in .env.
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { isStaging } = require('./helpers/staging.cjs');

const ROOT = __dirname;
const TEST_REPORTS = path.join(ROOT, 'Test Reports');

// TESTORDER is a leftover pipeline-testing scaffold, not a real brand — skip
// it so a stray folder never gets "uploaded" to the team-facing folder.
const EXCLUDE_BRANDS = new Set(['TESTORDER']);

const dateStr = process.env.TEST_DATE || require('./helpers/run-token.cjs').localDateToken();

function detectBrandsTestedOn(targetDate) {
  if (!fs.existsSync(TEST_REPORTS)) return [];
  const brands = [];
  for (const brandEntry of fs.readdirSync(TEST_REPORTS, { withFileTypes: true })) {
    // "_..." folders are scratch/pilot output, never a brand.
    if (!brandEntry.isDirectory() || EXCLUDE_BRANDS.has(brandEntry.name) || brandEntry.name.startsWith('_')) continue;
    const brandDir = path.join(TEST_REPORTS, brandEntry.name);
    const geoDirs = fs.readdirSync(brandDir, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('_'));
    const hasToday = geoDirs.some(geo => fs.existsSync(path.join(brandDir, geo.name, targetDate)));
    if (hasToday) brands.push(brandEntry.name);
  }
  return brands.sort();
}

function run(cmd, extraEnv = {}) {
  console.log(`\n> ${cmd}`);
  const result = spawnSync(cmd, { stdio: 'inherit', shell: true, env: { ...process.env, ...extraEnv } });
  if (result.status !== 0) {
    console.error(`\nCommand failed (exit ${result.status}): ${cmd}`);
    process.exit(1);
  }
}

(function main() {
  const brands = detectBrandsTestedOn(dateStr);
  if (brands.length === 0) {
    console.log(
      `No "Test Reports/<brand>/<geo>/${dateStr}" folders found — nothing to upload.\n` +
      `If today's run used a different date, re-run with TEST_DATE=YYYY-MM-DD.`
    );
    return;
  }

  console.log(`Detected brand(s) tested on ${dateStr}: ${brands.join(', ')}`);

  run('node dashboard/build-data.cjs');

  // Per brand: upload to OneDrive (every finished run of the date that OneDrive
  // does not have yet, each in its own run folder; it also rebuilds data.json
  // once the runs are there). Only when
  // that went through are the traces of passed/skipped tests removed; failed
  // and flaky tests keep theirs.
  const keepTraces = process.argv.includes('--keep-traces');
  const staging = isStaging();
  const { prunePassedTraces } = require('./scripts/prune-passed-traces.cjs');
  const { uploadToOneDrive, oneDriveDataDir } = require('./helpers/onedrive-upload.cjs');
  const { pruneLocalRuns } = require('./scripts/prune-local-runs.cjs');
  const keepLocal = process.argv.includes('--keep-local');
  const uploaded = [];
  const failed = [];
  for (const brand of brands) {
    console.log(`\n== ${brand} ==`);
    try {
      for (const line of uploadToOneDrive({ brand, date: dateStr, reportsRoot: TEST_REPORTS }).log) console.log(line);
      uploaded.push(brand);
    } catch (err) {
      console.error(`${brand}: OneDrive upload did not finish: ${err.message}\nTraces for ${brand} were kept.`);
      failed.push(brand);
      continue;
    }
    if (!keepTraces) {
      for (const line of prunePassedTraces({ root: TEST_REPORTS, brand, date: dateStr, dryRun: staging }).log) console.log(line);
    }
    // Older days of this brand that are now in OneDrive leave this computer;
    // the newest 3 runs per country stay, and so does any run whose only
    // screenshots and recordings are on this computer (2026-12-08).
    if (!keepLocal) {
      try {
        const local = pruneLocalRuns({ root: TEST_REPORTS, oneDriveDir: oneDriveDataDir().dir, brands: [brand], dryRun: staging });
        for (const line of local.log) console.log(line);
      } catch (err) {
        console.error(`${brand}: uploaded fine, but older runs could not be cleared from this computer: ${err.message}`);
      }
    }
  }

  console.log(`\nDone — ${dateStr}: uploaded to OneDrive: ${uploaded.join(', ') || 'none'}` +
    (failed.length ? `\nDid NOT finish for: ${failed.join(', ')} (see the messages above).` : ''));
  if (failed.length) process.exitCode = 1;
})();
