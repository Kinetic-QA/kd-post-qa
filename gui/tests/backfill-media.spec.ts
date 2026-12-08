/**
 * Back-fill of screenshots and recordings for older results-only runs.
 * Builds fake runs in the temp folder only (no GIFs, so no ffmpeg needed).
 * Run with: npx playwright test -c gui/tests/playwright.config.ts backfill-media
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { planBackfill, backfillRun } = require('../../scripts/backfill-media.cjs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { buildRun } = require('../../scripts/build-report-data.cjs');

const TODAY = '2026-12-08';

test.describe('back-fill pictures for results-only runs', () => {
  let tmp: string;
  let reports: string;
  let onedrive: string;

  // A finished run on this computer in the older layout (<date>/test-results/),
  // with one screenshot and one recording per check.
  const localRun = (brand: string, geo: string, date: string, statuses = ['passed', 'failed']) => {
    const tr = path.join(reports, brand, geo, date, 'test-results');
    const tests = statuses.map((status, i) => {
      const dir = path.join(tr, `t${i}`);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'shot.png'), `png${i}`);
      fs.writeFileSync(path.join(dir, 'video.webm'), `webm${i}`);
      return {
        title: `T-0${i}: Check ${i}`, file: 'p1/a.spec.ts',
        tests: [{ projectName: geo, results: [{ status, duration: 100, retry: 0, steps: [{ title: 'step', duration: 5 }],
          attachments: [
            { name: 'screenshot', contentType: 'image/png', path: `C:/elsewhere/test-results/t${i}/shot.png` },
            { name: 'video', contentType: 'video/webm', path: `C:/elsewhere/test-results/t${i}/video.webm` },
          ] }] }],
      };
    });
    fs.writeFileSync(path.join(tr, 'results.json'), JSON.stringify({ suites: [{ file: 'p1/a.spec.ts', specs: tests.map(t => ({ ...t, file: 'p1/a.spec.ts' })) }] }));
    return path.join(tr, 'results.json');
  };

  // What the pre-November migration left in OneDrive: report.json only, no file names.
  const resultsOnlyUpload = (brand: string, geo: string, date: string, resultsPath: string) => {
    const dir = path.join(onedrive, brand, date, geo);
    buildRun(resultsPath, { out: dir, brand, geo, date, run: 'test-results', 'no-gif': true });
    for (const f of fs.readdirSync(dir)) if (f !== 'report.json') fs.rmSync(path.join(dir, f));
    const r = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
    for (const s of r.specs) for (const t of s.tests) { delete t.shot; delete t.shots; delete t.video; delete t.gif; }
    r.reportOnly = true;
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(r));
    return dir;
  };

  test.beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backfill-test-'));
    reports = path.join(tmp, 'Test Reports');
    onedrive = path.join(tmp, 'Data');
    fs.mkdirSync(onedrive, { recursive: true });
  });
  test.afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  test('only runs the keep rule protects are planned: newest 3, 90 days or newer, or pinned', () => {
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01']) resultsOnlyUpload('LP', 'UK', d, localRun('LP', 'UK', d));
    fs.writeFileSync(path.join(onedrive, 'LP', '2026-01-01', 'UK', 'keep.txt'), 'LP 1.0 baseline');
    const { runs } = planBackfill(onedrive, reports, { today: TODAY });
    expect(runs.map((r: { date: string }) => r.date).sort()).toEqual(['2026-01-01', '2026-03-01', '2026-04-01', '2026-05-01']);
  });

  test('a run whose folder is gone from this computer is listed, not planned', () => {
    const rp = localRun('SG', 'UK', '2026-09-02');
    resultsOnlyUpload('SG', 'UK', '2026-09-02', rp);
    fs.rmSync(path.join(reports, 'SG'), { recursive: true });
    const plan = planBackfill(onedrive, reports, { today: TODAY });
    expect(plan.runs).toEqual([]);
    expect(plan.noLocalCopy).toEqual(['SG UK 2026-09-02']);
  });

  test('adds the files and their names; results, pins and other fields stay exactly as they were', () => {
    const dir = resultsOnlyUpload('I36', 'CA', '2026-09-03', localRun('I36', 'CA', '2026-09-03'));
    fs.writeFileSync(path.join(dir, 'keep.txt'), 'I36 baseline');
    const before = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
    const [run] = planBackfill(onedrive, reports, { today: TODAY }).runs;
    const res = backfillRun(run, { today: TODAY, noGif: true });
    expect(res.ok).toBe(true);
    const after = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
    expect(after.reportOnly).toBeUndefined();
    expect(after.mediaBackfilled).toBe(TODAY);
    const strip = (r: any) => r.specs.map((s: any) => s.tests.map((t: any) => ({ ...t, shot: undefined, shots: undefined, video: undefined, gif: undefined })));
    expect(strip(after)).toEqual(strip(before));
    for (const s of after.specs) for (const t of s.tests) {
      expect(fs.existsSync(path.join(dir, t.shot))).toBe(true);
      expect(fs.existsSync(path.join(dir, t.video))).toBe(true);
    }
    expect(fs.readFileSync(path.join(dir, 'keep.txt'), 'utf8')).toBe('I36 baseline');
    // Done once: the run now has recordings in OneDrive, so it is not planned again.
    expect(planBackfill(onedrive, reports, { today: TODAY }).runs).toEqual([]);
  });

  test('if the local run does not match the OneDrive results row for row, nothing is written', () => {
    const dir = resultsOnlyUpload('PC', 'ES', '2026-08-26', localRun('PC', 'ES', '2026-08-26'));
    localRun('PC', 'ES', '2026-08-26', ['passed', 'passed']); // a different run now on this computer
    const before = fs.readFileSync(path.join(dir, 'report.json'), 'utf8');
    const [run] = planBackfill(onedrive, reports, { today: TODAY }).runs;
    const res = backfillRun(run, { today: TODAY, noGif: true });
    expect(res.ok).toBe(false);
    expect(res.why).toMatch(/row 2 differs/);
    expect(fs.readdirSync(dir)).toEqual(['report.json']);
    expect(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')).toBe(before);
  });

  test('newer layout: OneDrive says "test-results", the day has two run folders, the matching one is used', () => {
    const day = path.join(reports, 'SNG', 'UK', '2026-09-18');
    const moveInto = (runName: string) => {
      fs.mkdirSync(path.join(day, runName), { recursive: true });
      fs.renameSync(path.join(day, 'test-results'), path.join(day, runName, 'test-results'));
    };
    // The uploaded run, in its own run folder.
    localRun('SNG', 'UK', '2026-09-18');
    moveInto('run-16-15-37');
    const dir = resultsOnlyUpload('SNG', 'UK', '2026-09-18', path.join(day, 'run-16-15-37', 'test-results', 'results.json'));
    // A later re-run the same day that differs.
    localRun('SNG', 'UK', '2026-09-18', ['passed', 'passed']);
    moveInto('run-17-00-00');
    const [run] = planBackfill(onedrive, reports, { today: TODAY }).runs;
    expect(run.candidates).toHaveLength(2);
    const res = backfillRun(run, { today: TODAY, noGif: true });
    expect(res.ok).toBe(true);
    const after = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'));
    expect(after.specs[0].tests.map((x: any) => x.status)).toEqual(['passed', 'failed']);
    expect(after.specs[0].tests.every((x: any) => x.video)).toBe(true);
  });

  test('the day\'s combined report is rebuilt to name the files too', () => {
    const dir = resultsOnlyUpload('SC', 'UK', '2026-09-09', localRun('SC', 'UK', '2026-09-09'));
    const dayReport = path.join(path.dirname(dir), 'report.json');
    fs.writeFileSync(dayReport, '{"geo":"all","specs":[]}');
    const [run] = planBackfill(onedrive, reports, { today: TODAY }).runs;
    expect(backfillRun(run, { today: TODAY, noGif: true }).ok).toBe(true);
    const day = JSON.parse(fs.readFileSync(dayReport, 'utf8'));
    const names = day.specs.flatMap((s: any) => s.tests.map((t: any) => t.video)).filter(Boolean);
    expect(names.length).toBe(2);
    expect(names.every((n: string) => n.startsWith('UK/'))).toBe(true);
  });
});
