/**
 * Unit tests for the OneDrive retention clean-up (PLAN.md "Retention, agreed").
 * Builds a fake Data/ folder in the temp folder — never touches OneDrive.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts retention-cleanup
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { planRetention, applyRetention } = require('../../scripts/retention-cleanup.cjs');

type Run = { brand: string; date: string; geo: string; keepReasons: string[]; media: { path: string }[] };

function makeRun(root: string, brand: string, date: string, geo: string, extra: Record<string, string> = {}): string {
  const dir = path.join(root, brand, date, geo);
  fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
  const files: Record<string, string> = {
    'report.json': '{}', 'a.png': 'x', 'a.gif': 'x', 'a.webp': 'x', 'a.webm': 'x', 'notes.txt': 'x', 'sub/b.png': 'x', ...extra,
  };
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
  return dir;
}

test.describe('retention clean-up', () => {
  let root: string;
  test.beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'retention-test-'));
    fs.writeFileSync(path.join(root, 'data.json'), '{}');
    fs.mkdirSync(path.join(root, 'SC', '2026-01-01'), { recursive: true });
    fs.writeFileSync(path.join(root, 'SC', '2026-01-01', 'report.json'), '{}'); // day-level combined report
  });
  test.afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  const find = (runs: Run[], brand: string, geo: string, date: string) =>
    runs.find(r => r.brand === brand && r.geo === geo && r.date === date)!;

  test('keeps the newest 3 per brand + country even when old; sweeps older ones', () => {
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01', '2026-05-01']) makeRun(root, 'SC', d, 'UK');
    const { runs } = planRetention(root, { today: '2026-12-08' });
    expect(find(runs, 'SC', 'UK', '2026-05-01').keepReasons[0]).toContain('newest 1');
    expect(find(runs, 'SC', 'UK', '2026-03-01').keepReasons[0]).toContain('newest 3');
    expect(find(runs, 'SC', 'UK', '2026-02-01').keepReasons).toEqual([]);
    expect(find(runs, 'SC', 'UK', '2026-01-01').media).toHaveLength(5); // png, gif, webp, webm + sub/b.png
  });

  test('counts each country separately', () => {
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']) makeRun(root, 'SC', d, 'UK');
    makeRun(root, 'SC', '2026-01-01', 'ES');
    const { runs } = planRetention(root, { today: '2026-12-08' });
    expect(find(runs, 'SC', 'ES', '2026-01-01').keepReasons[0]).toContain('newest 1 of 1');
    expect(find(runs, 'SC', 'UK', '2026-01-01').keepReasons).toEqual([]);
  });

  test('each run folder is its own run; the old-way run keeps only its own media', () => {
    // 2026-03-01: an old-way run (report.json straight in UK/, started 10:00)
    // plus a later run in its own folder (UK/11-00-00). Then two older days.
    const flat = makeRun(root, 'SC', '2026-03-01', 'UK', { 'report.json': '{"run":"run-10-00-00"}' });
    makeRun(root, 'SC', '2026-03-01', path.join('UK', '11-00-00'), { 'report.json': '{"run":"run-11-00-00"}' });
    makeRun(root, 'SC', '2026-02-01', 'UK');
    makeRun(root, 'SC', '2026-01-01', 'UK');
    const { runs } = planRetention(root, { today: '2026-12-08' }) as { runs: (Run & { run: string | null })[] };
    const uk = runs.filter(r => r.geo === 'UK');
    expect(uk).toHaveLength(4);
    const ownFolder = uk.find(r => r.run === '11-00-00')!;
    const oldWay = uk.find(r => r.date === '2026-03-01' && r.run === null)!;
    expect(ownFolder.keepReasons[0]).toContain('newest 1 of 4');
    expect(oldWay.keepReasons[0]).toContain('newest 2 of 4');
    // Two runs on one day use two of the three places: the oldest day is swept.
    expect(find(runs, 'SC', 'UK', '2026-01-01').keepReasons).toEqual([]);
    // Not part of the sweep, but its media list must never reach into 11-00-00.
    const flatMedia = planRetention(root, { today: '2026-12-08', keepLast: 1 }).runs
      .find((r: Run & { run: string | null }) => r.date === '2026-03-01' && r.run === null).media as { path: string }[];
    expect(flatMedia.length).toBe(5);
    expect(flatMedia.every(m => path.dirname(m.path).startsWith(flat) && !m.path.includes('11-00-00'))).toBe(true);
  });

  test('keeps anything 90 days old or newer; 91 days is swept', () => {
    for (const d of ['2026-12-01', '2026-11-30', '2026-11-29', '2026-09-09', '2026-09-08']) makeRun(root, 'MC', d, 'ES');
    const { runs } = planRetention(root, { today: '2026-12-08' });
    expect(find(runs, 'MC', 'ES', '2026-09-09').keepReasons).toEqual(['90 days old']);
    expect(find(runs, 'MC', 'ES', '2026-09-08').keepReasons).toEqual([]);
  });

  test('a .keep pin protects a run whatever its age, and shows its label', () => {
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']) makeRun(root, 'GC', d, 'UK');
    fs.writeFileSync(path.join(root, 'GC', '2026-01-01', 'UK', '.keep'), 'GC 2.1 release baseline\n');
    const { runs } = planRetention(root, { today: '2026-12-08' });
    expect(find(runs, 'GC', 'UK', '2026-01-01').keepReasons).toEqual(['pinned: GC 2.1 release baseline']);
    expect(find(runs, 'GC', 'UK', '2026-01-01').media).toEqual([]);
  });

  test('keep.txt pins a run too (the page can read it; it cannot read .keep)', () => {
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']) makeRun(root, 'GC', d, 'UK');
    fs.writeFileSync(path.join(root, 'GC', '2026-01-01', 'UK', 'keep.txt'), ['', 'GC 2.9 release baseline', ''].join('\n'));
    const { runs } = planRetention(root, { today: '2026-12-08' });
    expect(find(runs, 'GC', 'UK', '2026-01-01').keepReasons).toEqual(['pinned: GC 2.9 release baseline']);
  });

  test('applying deletes media only; report.json, data.json, .keep and other files stay', () => {
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']) makeRun(root, 'SC', d, 'UK');
    const plan = planRetention(root, { today: '2026-12-08' });
    const done = applyRetention(plan);
    expect(done.files).toBe(5);
    const swept = path.join(root, 'SC', '2026-01-01', 'UK');
    expect(fs.readdirSync(swept).sort()).toEqual(['notes.txt', 'report.json', 'sub']);
    expect(fs.readdirSync(path.join(swept, 'sub'))).toEqual([]);
    expect(fs.existsSync(path.join(root, 'data.json'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'SC', '2026-01-01', 'report.json'))).toBe(true);
    expect(fs.readdirSync(path.join(root, 'SC', '2026-04-01', 'UK'))).toContain('a.webm');
    // Safe to run again: nothing left to remove.
    expect(applyRetention(planRetention(root, { today: '2026-12-08' })).files).toBe(0);
  });

  test('a cleaned run says when, names no media, and keeps every result', () => {
    const row = { id: 'BN-01', name: 'Banner', status: 'failed', ms: 12, error: 'x', shot: 'a.png', shots: ['a.png', 'a2.png'], video: 'a.webm', anim: 'a.webp', gif: 'a.gif' };
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']) {
      makeRun(root, 'SC', d, 'UK', { 'report.json': JSON.stringify({ brand: 'SC', run: 'run-10-00-00', specs: [{ file: 'b.spec.ts', tests: [row] }] }) });
    }
    // The day's combined report also holds ES and a later UK run; only the cleaned run's rows change.
    const day = path.join(root, 'SC', '2026-01-01', 'report.json');
    const esRow = { id: 'E', video: 'ES/a.webm' };
    const laterRow = { id: 'L', video: 'UK/11-00-00/a.webm' };
    fs.writeFileSync(day, JSON.stringify({ geo: 'all', specs: [{ file: 'b.spec.ts', tests: [{ id: 'BN-01', shot: 'UK/a.png', shots: ['UK/a.png'], video: 'UK/a.webm', gif: 'UK/a.gif' }, esRow, laterRow] }] }));

    applyRetention(planRetention(root, { today: '2026-12-08' }), { today: '2026-12-08' });
    const read = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));
    const cleaned = read(path.join(root, 'SC', '2026-01-01', 'UK', 'report.json'));
    expect(cleaned.mediaCleared).toBe('2026-12-08');
    expect(cleaned.specs[0].tests).toEqual([{ id: 'BN-01', name: 'Banner', status: 'failed', ms: 12, error: 'x' }]);
    expect(read(day).specs[0].tests).toEqual([{ id: 'BN-01' }, esRow, laterRow]);
    const kept = read(path.join(root, 'SC', '2026-04-01', 'UK', 'report.json'));
    expect(kept.mediaCleared).toBeUndefined();
    expect(kept.specs[0].tests[0]).toEqual(row);
  });

  test('a run whose report cannot be read keeps its media and is listed', () => {
    for (const d of ['2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01']) makeRun(root, 'SC', d, 'UK');
    const dir = path.join(root, 'SC', '2026-01-01', 'UK');
    fs.writeFileSync(path.join(dir, 'report.json'), '{broken');
    const done = applyRetention(planRetention(root, { today: '2026-12-08' }));
    expect(done.files).toBe(0);
    expect(done.failed).toHaveLength(1);
    expect(fs.existsSync(path.join(dir, 'a.png'))).toBe(true);
  });

  test('ignores folders that are not brand/date/country, like old _combined folders', () => {
    makeRun(root, 'PC', '2026-01-01', '_combined-UK-ES');
    fs.mkdirSync(path.join(root, 'PC', 'not-a-date'), { recursive: true });
    const { runs, ignored } = planRetention(root, { today: '2026-12-08' });
    expect(runs.filter((r: Run) => r.brand === 'PC')).toEqual([]);
    expect(ignored).toEqual(expect.arrayContaining(['PC/2026-01-01/_combined-UK-ES', 'PC/not-a-date']));
  });
});
