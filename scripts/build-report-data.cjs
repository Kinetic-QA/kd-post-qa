// Report data for the QA Automated Regression page (PLAN.md, 2026-12-04:
// "The Artifact Shows the Report: report.json, Screenshots and GIF Recordings";
// 2026-12-07: "Recordings: Replace GIF with Animated WebP").
//
// The page reads the shared OneDrive folder through the viewer's Microsoft 365
// connector, which serves JSON and images but refuses video and can't fetch a
// large single-file HTML. So a run is turned into small readable files:
//   report.json      the whole run, in the shape the page parses
//   shot-*.png       every screenshot (one row can have several)
//   *.webm           every recording, kept as the full-quality evidence
//   *.webp           each recording as an animated WebP (field "anim"), which the
//                    page can play: full colour and 900 px wide, about the size
//                    of the old 560 px, 256-colour GIF. Runs uploaded before
//                    2026-12-16 have a .gif (field "gif") instead and keep it.
//
// Read-only on the run folder. Writes only into --out.
//
// Usage:
//   node scripts/build-report-data.cjs <run>/test-results/results.json --out <dir>
//        [--brand MC --geo ES --date 2026-11-23 --run run-15-00-13]   (else read from the path)
//        [--no-anim]                                                  (skip the ffmpeg step; --no-gif still works)
//   node scripts/build-report-data.cjs --combine <out>/report.json <a>/report.json <b>/report.json ...
//        writes one report holding every GEO's checks, with geo "all".
//
// Animations use the ffmpeg that comes with the project (the ffmpeg-static package,
// installed by npm install). FFMPEG_PATH, or an ffmpeg on PATH, is the fallback.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { isRunId, runIdFromStart } = require('../helpers/run-id.cjs');

const ERROR_CAP = 1500;
const ANIM_MAX_BYTES = 3.5 * 1024 * 1024;
// First the PLAN.md setting, then its fallbacks in order, until the WebP is
// under the limit. A long recording (e.g. the banner check across every page)
// can still be over at the PLAN's last step, so one smaller step follows.
const ANIM_STEPS = [
  { vf: 'fps=4,scale=900:-1:flags=lanczos', q: 55 },
  { vf: 'fps=4,scale=900:-1:flags=lanczos', q: 40 },
  { vf: 'fps=3,scale=720:-1:flags=lanczos', q: 40 },
  { vf: 'fps=2,scale=560:-1:flags=lanczos', q: 40 },
  { vf: 'fps=1,scale=480:-1:flags=lanczos', q: 35 },
];

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-anim' || a === '--no-gif') args['no-anim'] = true;
    else if (a === '--combine') args.combine = true;
    else if (a.startsWith('--')) args[a.slice(2)] = argv[++i];
    else args._.push(a);
  }
  return args;
}

// Thrown, not process.exit: the GUI upload calls these functions directly.
function fail(msg) {
  throw new Error(msg);
}

const stripAnsi = s => String(s ?? '').replace(/\u001b\[[0-9;]*m/g, '');
const normSlashes = p => String(p).replace(/\\/g, '/');
const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const mb = n => `${(n / 1024 / 1024).toFixed(1)} MB`;

// Attachment paths in results.json are absolute and Windows-style, possibly
// from another drive or machine. Resolve them by the part after "test-results/".
function resolveAttachment(p, testResultsDir) {
  const norm = normSlashes(p);
  if (fs.existsSync(norm)) return norm;
  const i = norm.lastIndexOf('/test-results/');
  if (i >= 0) {
    const local = path.join(testResultsDir, norm.slice(i + '/test-results/'.length));
    if (fs.existsSync(local)) return local;
  }
  return null;
}

// "LW-01: Login flow - successful login" -> id + name. No colon -> no id.
function splitTitle(title) {
  const i = title.indexOf(':');
  if (i <= 0) return { id: '', name: title.trim() };
  return { id: title.slice(0, i).trim(), name: title.slice(i + 1).trim() };
}

// Walks suites -> specs -> tests -> results. Each attempt (result) is one row,
// so a retried test keeps its own screenshot and recording per attempt.
function collectRows(results) {
  const byFile = new Map();
  const walk = (suite, file) => {
    const f = suite.file || file;
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        for (const result of test.results ?? []) {
          if (!byFile.has(spec.file || f)) byFile.set(spec.file || f, []);
          byFile.get(spec.file || f).push({ spec, test, result });
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child, f);
  };
  for (const s of results.suites ?? []) walk(s, s.file);
  return byFile;
}

function findFfmpeg() {
  let bundled = null;
  try { bundled = require('ffmpeg-static'); } catch { /* package missing — try the others */ }
  const candidates = [bundled, process.env.FFMPEG_PATH, 'ffmpeg'].filter(Boolean);
  for (const c of candidates) {
    const r = spawnSync(c, ['-version'], { stdio: 'ignore', shell: false });
    if (r.status === 0) return c;
  }
  return null;
}

function makeAnim(ffmpeg, src, dest) {
  // One retry: a conversion that fails once (seen 2026-12-04, likely Windows
  // briefly locking the file) succeeded every time when simply run again.
  const once = ({ vf, q }) => spawnSync(ffmpeg, [
    '-v', 'error', '-y', '-i', src, '-vf', vf,
    '-c:v', 'libwebp_anim', '-lossless', '0', '-q:v', String(q), '-loop', '0', '-an', dest,
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const run = step => { const r = once(step); return r.status === 0 ? r : once(step); };
  for (const step of ANIM_STEPS) {
    const r = run(step);
    if (r.status !== 0) return `ffmpeg failed: ${String(r.stderr).trim().slice(0, 200)}`;
    if (fs.statSync(dest).size <= ANIM_MAX_BYTES) return null;
  }
  return `WebP still ${mb(fs.statSync(dest).size)} at the smallest setting (kept anyway; the .webm is the full recording)`;
}

function buildRun(resultsPath, args) {
  if (!fs.existsSync(resultsPath)) fail(`results.json not found: ${resultsPath}`);
  const outDir = args.out;
  if (!outDir) fail('Give --out <folder>');
  const testResultsDir = path.dirname(path.resolve(resultsPath));

  // Test Reports/<BRAND>/<GEO>/<date>/run-HH-MM-SS/test-results/results.json
  const parts = normSlashes(path.resolve(resultsPath)).split('/');
  const fromPath = parts.length >= 6
    ? { brand: parts[parts.length - 6], geo: parts[parts.length - 5], date: parts[parts.length - 4], run: parts[parts.length - 3] }
    : {};
  const meta = {
    brand: args.brand || fromPath.brand,
    geo: args.geo || fromPath.geo,
    date: args.date || fromPath.date,
    run: args.run || fromPath.run,
  };
  for (const k of ['brand', 'geo', 'date', 'run']) if (!meta[k]) fail(`Could not tell the ${k} from the path; pass --${k}`);

  const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
  // A run from before the run-HH-MM-SS folders existed sits in a plain
  // test-results/ folder, so the path gives no run name. Every report still
  // gets one, worked out from the run's start time (helpers/run-id.cjs).
  if (!isRunId(meta.run) && results.stats?.startTime) meta.run = runIdFromStart(results.stats.startTime) || meta.run;
  fs.mkdirSync(outDir, { recursive: true });

  const skipAnim = Boolean(args['no-anim'] || args['no-gif']); // 'no-gif': older callers (backfill-media)
  const ffmpeg = skipAnim ? null : findFfmpeg();
  const problems = [];
  if (!skipAnim && !ffmpeg) problems.push('ffmpeg not found (PATH or FFMPEG_PATH) — no animations made');

  const usedNames = new Set();
  const uniqueName = (base, ext) => {
    let name = `${base}${ext}`;
    for (let n = 2; usedNames.has(name.toLowerCase()); n++) name = `${base}-${n}${ext}`;
    usedNames.add(name.toLowerCase());
    return name;
  };

  let rowIndex = 0;
  const counts = { shots: 0, videos: 0, anims: 0 };
  const specs = [];
  for (const [file, rows] of collectRows(results)) {
    const tests = [];
    for (const { spec, test, result } of rows) {
      rowIndex++;
      const { id, name } = splitTitle(spec.title);
      const geo = test.projectName || meta.geo;
      const idPart = id || slugify(name).slice(0, 20) || 'test';
      const retry = result.retry ?? 0;
      const retryPart = retry > 0 ? `-retry${retry}` : '';
      const row = {
        id, name, geo,
        status: result.status,
        ms: result.duration ?? 0,
        steps: (result.steps ?? []).map(s => [s.title, s.duration ?? 0]),
      };
      if (retry > 0) row.retry = retry;
      const firstError = (result.errors ?? [])[0] ?? result.error;
      if (firstError) row.error = stripAnsi(firstError.message ?? firstError.value ?? '').slice(0, ERROR_CAP);

      // Every screenshot: Playwright's own plus any the test attached.
      const shots = [];
      for (const att of result.attachments ?? []) {
        if (!/^image\//.test(att.contentType ?? '')) continue;
        const base = `shot-${geo}-${idPart}-${rowIndex}${shots.length ? `-${shots.length + 1}` : ''}`;
        const ext = att.contentType === 'image/jpeg' ? '.jpg' : '.png';
        const dest = uniqueName(base, ext);
        if (att.path) {
          const src = resolveAttachment(att.path, testResultsDir);
          if (!src) { problems.push(`missing screenshot for ${geo} ${idPart}: ${att.path}`); continue; }
          fs.copyFileSync(src, path.join(outDir, dest));
        } else if (att.body) {
          fs.writeFileSync(path.join(outDir, dest), Buffer.from(att.body, 'base64'));
        } else continue;
        shots.push(dest);
        counts.shots++;
      }
      if (shots.length) row.shot = shots[0];
      if (shots.length > 1) row.shots = shots;

      // Recording: keep the .webm, add an animated WebP the page can play inline.
      const video = (result.attachments ?? []).find(a => a.name === 'video' && a.path);
      if (video) {
        const src = resolveAttachment(video.path, testResultsDir);
        if (!src) problems.push(`missing recording for ${geo} ${idPart}: ${video.path}`);
        else {
          const base = `${geo}-${idPart}-${slugify(name)}${retryPart}`;
          const webm = uniqueName(base, '.webm');
          fs.copyFileSync(src, path.join(outDir, webm));
          row.video = webm;
          counts.videos++;
          if (ffmpeg) {
            const anim = uniqueName(base, '.webp');
            const err = makeAnim(ffmpeg, src, path.join(outDir, anim));
            if (err) problems.push(`${geo} ${idPart}: ${err}`);
            else { row.anim = anim; counts.anims++; }
          }
        }
      }
      tests.push(row);
    }
    specs.push({ file: normSlashes(file), tests });
  }

  const report = {
    brand: meta.brand, geo: meta.geo, date: meta.date, run: meta.run,
    generatedAt: results.stats?.startTime ?? new Date().toISOString(),
    durationMs: Math.round(results.stats?.duration ?? 0),
    specs,
  };
  const reportPath = path.join(outDir, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report));

  const total = fs.readdirSync(outDir).reduce((n, f) => n + fs.statSync(path.join(outDir, f)).size, 0);
  const log = [
    `${meta.brand} ${meta.geo} ${meta.date} ${meta.run}: ${rowIndex} checks, ${counts.shots} screenshots, ${counts.videos} recordings, ${counts.anims} animations`,
    `report.json ${(fs.statSync(reportPath).size / 1024).toFixed(0)} KB; folder ${mb(total)} -> ${outDir}`,
    ...problems.map(p => `WARNING: ${p}`),
  ];
  return { log, problems, bytes: total };
}

// Combined day report: every GEO's checks in one file, geo "all". Each check
// already carries its own geo, so no new fields are needed.
function combine(outPath, inputs) {
  if (inputs.length === 0) fail('Give the per-GEO report.json files to combine');
  const reports = inputs.map(p => JSON.parse(fs.readFileSync(p, 'utf8')));
  const brands = [...new Set(reports.map(r => r.brand))];
  const dates = [...new Set(reports.map(r => r.date))];
  if (brands.length > 1 || dates.length > 1) fail(`Combine one brand and date at a time (got ${brands.join(',')} / ${dates.join(',')})`);
  // Files are named per run folder, so prefix each check's media with the path
  // from the day folder to that run's folder: "ES" for a run stored the old
  // way, "ES/18-44-07" for a run in its own folder.
  const specs = new Map();
  inputs.forEach((p, i) => {
    const folder = normSlashes(path.relative(path.dirname(outPath), path.dirname(p)));
    const prefix = m => (m ? `${folder}/${m}` : m);
    for (const s of reports[i].specs) {
      if (!specs.has(s.file)) specs.set(s.file, []);
      for (const t of s.tests) {
        // "gif" stays for runs uploaded before the WebP change (2026-12-16).
        const row = { ...t, shot: prefix(t.shot), video: prefix(t.video), anim: prefix(t.anim), gif: prefix(t.gif) };
        if (t.shots) row.shots = t.shots.map(prefix);
        for (const k of ['shot', 'video', 'anim', 'gif']) if (row[k] === undefined) delete row[k];
        specs.get(s.file).push(row);
      }
    }
  });
  const report = {
    brand: brands[0], geo: 'all', date: dates[0],
    run: reports.map(r => `${r.geo}:${r.run}`).join(','),
    generatedAt: reports.map(r => r.generatedAt).sort()[0],
    durationMs: reports.reduce((n, r) => n + (r.durationMs || 0), 0),
    specs: [...specs].map(([file, tests]) => ({ file, tests })),
  };
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report));
  return `Combined ${inputs.length} GEO report(s) -> ${outPath} (${report.specs.reduce((n, s) => n + s.tests.length, 0)} checks)`;
}

module.exports = { buildRun, combine };

if (require.main === module) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.combine) console.log(combine(args._[0], args._.slice(1)));
    else {
      const { log, problems } = buildRun(args._[0], args);
      for (const line of log) console.log(line);
      process.exitCode = problems.length > 0 ? 2 : 0;
    }
  } catch (err) {
    console.error(`ERROR: ${err.message}`);
    process.exit(1);
  }
}
