// One-off clean-up: removes a recording's old .gif where the same recording is
// already there as an animated .webp (agreed 2026-12-17). A GIF is only listed when
//   - its row in report.json names both files, and they have the same name, and
//   - the .webp is really in the folder and is not empty.
// Runs that only have GIFs are never touched. report.json (and the day's
// combined one) stops naming a GIF before the file goes.
//
// Default is a DRY RUN: it only lists. Add --apply to delete.
//   node scripts/remove-old-gifs.cjs  [--dir <Data folder>] [--apply]
// The STAGING copy refuses --apply on any folder outside the system temp folder.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { planRetention, dropFromDayReport } = require('./retention-cleanup.cjs');

const rowsOf = report => (report.specs ?? []).flatMap(s => s.tests ?? []);
const mb = n => `${(n / 1024 / 1024).toFixed(1)} MB`;
const sizeOf = p => (fs.existsSync(p) ? fs.statSync(p).size : 0);

/** Which GIFs have a WebP twin. Reads only. */
function planGifs(dataDir) {
  const out = [];
  for (const r of planRetention(dataDir, { today: '2000-01-01' }).runs) {
    const reportPath = path.join(r.dir, 'report.json');
    if (!fs.existsSync(reportPath)) continue;
    let report;
    try { report = JSON.parse(fs.readFileSync(reportPath, 'utf8')); } catch { continue; }
    const gifs = rowsOf(report)
      .filter(t => t.gif && t.anim && t.anim === t.gif.replace(/\.gif$/i, '.webp') && path.basename(t.gif) === t.gif)
      .filter(t => sizeOf(path.join(r.dir, t.anim)) > 0 && sizeOf(path.join(r.dir, t.gif)) > 0)
      .map(t => ({ name: t.gif, bytes: sizeOf(path.join(r.dir, t.gif)) }));
    if (gifs.length) out.push({ ...r, gifs });
  }
  return out;
}

function removeGifs(runs) {
  let files = 0;
  let bytes = 0;
  for (const r of runs) {
    const names = new Set(r.gifs.map(g => g.name));
    const reportPath = path.join(r.dir, 'report.json');
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    for (const t of rowsOf(report)) if (names.has(t.gif)) delete t.gif;
    dropFromDayReport(r, ['gif'], names);
    fs.writeFileSync(reportPath, JSON.stringify(report));
    for (const g of r.gifs) { fs.rmSync(path.join(r.dir, g.name), { force: true }); files++; bytes += g.bytes; }
  }
  return { files, bytes };
}

function main(argv) {
  const ROOT = path.join(__dirname, '..');
  require('dotenv').config({ path: path.join(ROOT, '.env') });
  const { isStaging } = require('../helpers/staging.cjs');
  const i = argv.indexOf('--dir');
  const dataDir = i >= 0 ? argv[i + 1] : process.env.ONEDRIVE_QA_DIR;
  const apply = argv.includes('--apply');
  if (!dataDir || !fs.existsSync(dataDir)) throw new Error('OneDrive folder not found. Nothing was deleted.');
  const rel = path.relative(os.tmpdir(), path.resolve(dataDir));
  if (apply && isStaging() && (rel.startsWith('..') || path.isAbsolute(rel))) {
    throw new Error('STAGING never deletes from a real folder. Run without --apply, or use the live copy. Nothing was deleted.');
  }
  const runs = planGifs(dataDir);
  console.log(`${apply ? 'REMOVING' : 'DRY RUN (nothing deleted)'}: ${dataDir}\n`);
  for (const r of runs) console.log(`  ${`${r.brand} ${r.geo} ${r.date}${r.run ? ` ${r.run}` : ''}`.padEnd(28)} ${String(r.gifs.length).padStart(3)} GIFs  ${mb(r.gifs.reduce((n, g) => n + g.bytes, 0))}`);
  const all = runs.flatMap(r => r.gifs);
  console.log(`\n${runs.length} runs, ${all.length} GIFs that also exist as WebP, ${mb(all.reduce((n, g) => n + g.bytes, 0))}.`);
  if (!apply) { console.log('Dry run only. Add --apply to delete these GIFs.'); return; }
  const done = removeGifs(runs);
  console.log(`Deleted ${done.files} GIFs, freed ${mb(done.bytes)}. The WebP and video of each recording stay.`);
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exit(1); }
}

module.exports = { planGifs, removeGifs };
