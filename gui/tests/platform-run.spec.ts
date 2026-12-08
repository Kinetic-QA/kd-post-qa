/**
 * Unit tests for the "which platforms were really checked" logic: the checker
 * only runs the mobile project when the ticket names mobile (TEST_MOBILE=true),
 * and reports what the test's own results show ran — never an assumption.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts
 *
 * Pure logic — no browser, no Jira.
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import sharp from 'sharp';
import { platformsFromProjectNames, platformsActuallyRun, platformOfProject, finalAttempts, refineAttempts, readRunAttempts, RunAttempt } from '../jira-checker-support';
import { toPagePixels } from '../../src/evidence-annotate';
import { buildDecisions } from '../jira-review-support';

test.describe('platforms the test really covered', () => {
  test('project names: "<geo>" is desktop, "<geo>-mobile" is mobile', () => {
    expect(platformsFromProjectNames(['AB'])).toEqual(['desktop']);
    expect(platformsFromProjectNames(['AB-mobile'])).toEqual(['mobile']);
    expect(platformsFromProjectNames(['AB-mobile', 'AB'])).toEqual(['desktop', 'mobile']);
    expect(platformsFromProjectNames([])).toEqual([]);
  });

  const withResults = (projects: string[]) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-run-'));
    const dir = path.join(root, 'Test Reports', 'SNG', 'AB', '2026-12-07', 'run-10-00-00', 'test-results');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({
      suites: [{ specs: [{ title: 'pixel', tests: projects.map(p => ({ projectName: p, results: [{ status: 'passed' }] })) }], suites: [] }],
    }));
    return root;
  };

  test('read from the newest results file; desktop only when no mobile project ran', () => {
    const cwd = process.cwd();
    const root = withResults(['AB']);
    try {
      process.chdir(root);
      expect(platformsActuallyRun('SNG', 'AB', 0)).toEqual(['desktop']);
    } finally { process.chdir(cwd); }
  });

  test('both when the mobile project ran too', () => {
    const cwd = process.cwd();
    const root = withResults(['AB', 'AB-mobile']);
    try {
      process.chdir(root);
      expect(platformsActuallyRun('SNG', 'AB', 0)).toEqual(['desktop', 'mobile']);
    } finally { process.chdir(cwd); }
  });

  test('null (unknown) when the results are missing, so the caller never claims mobile', () => {
    const cwd = process.cwd();
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-run-empty-'));
    try {
      process.chdir(empty);
      expect(platformsActuallyRun('SNG', 'AB', 0)).toBeNull();
      expect(platformsActuallyRun(undefined, 'AB', 0)).toBeNull();
    } finally { process.chdir(cwd); }
  });

  test('a ticket naming desktop and mobile, checked on desktop only, raises the question', () => {
    const base = {
      description: 'The pixel should fire on desktop and mobile. https://ab.example.com/', comments: [], brand: 'SNG', geo: 'AB',
      marketRecorded: true, requiredPlatforms: ['desktop', 'mobile'] as Array<'desktop' | 'mobile'>, hasCheckableStatements: true,
    };
    expect(buildDecisions({ ...base, checkedPlatforms: ['desktop'] }).map(d => d.id)).toEqual(['platform-unchecked']);
    expect(buildDecisions({ ...base, checkedPlatforms: ['desktop', 'mobile'] })).toEqual([]);
  });
});

const attempt = (project: string, retry: number, errors: string[], shots: string[], title = 'pixel'): RunAttempt =>
  ({ title, project, platform: platformOfProject(project), retry, errors, screenshotPaths: shots });

test.describe('one settled attempt per platform, labelled', () => {
  test('a project name ending in -mobile is the mobile project', () => {
    expect(platformOfProject('AB')).toBe('desktop');
    expect(platformOfProject('AB-mobile')).toBe('mobile');
  });

  test('keeps the last retry of each test per project, desktop first', () => {
    const f = finalAttempts([
      attempt('AB-mobile', 0, ['m0'], []), attempt('AB-mobile', 1, ['m1'], []),
      attempt('AB', 0, ['d0'], []), attempt('AB', 1, ['d1'], []),
    ]);
    expect(f.map(a => a.project + ':' + a.retry)).toEqual(['AB:1', 'AB-mobile:1']);
  });

  test('two different tests in one project are both kept', () => {
    const f = finalAttempts([attempt('AB', 0, ['a'], [], 'first'), attempt('AB', 0, ['b'], [], 'second')]);
    expect(f).toHaveLength(2);
  });

  test('when both platforms ran, errors are tagged and repeats dropped; screenshots carry their platform', () => {
    const r = refineAttempts([
      attempt('AB', 0, ['boom'], ['/d/finished.png']), attempt('AB', 1, ['boom', 'boom'], ['/d/finished-retry.png']),
      attempt('AB-mobile', 1, ['boom', 'only mobile'], ['/m/finished.png']),
    ]);
    expect(r.errors).toEqual(['[Desktop] boom', '[Mobile] boom', '[Mobile] only mobile']);
    expect(r.screenshots).toEqual([
      { path: '/d/finished-retry.png', platform: 'Desktop' }, { path: '/m/finished.png', platform: 'Mobile' },
    ]);
  });

  test('a desktop-only run reads exactly as before: no tags', () => {
    const r = refineAttempts([attempt('AB', 0, ['boom'], []), attempt('AB', 1, ['boom'], ['/d/a.png'])]);
    expect(r.errors).toEqual(['boom']);
    expect(r.screenshots).toEqual([{ path: '/d/a.png', platform: 'Desktop' }]);
  });

  test('attempts are read from the newest results file, with retry numbers and platform', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'attempts-'));
    const dir = path.join(root, 'Test Reports', 'SNG', 'AB', '2026-12-07', 'run-10-00-00', 'test-results');
    fs.mkdirSync(dir, { recursive: true });
    const shot = path.join(dir, 'shot.png');
    fs.writeFileSync(shot, 'x');
    const mk = (projectName: string, retry: number) => ({ projectName, results: [{ retry, status: 'failed', errors: [{ message: 'bad' }], attachments: [{ contentType: 'image/png', path: shot }] }] });
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ suites: [{ specs: [{ title: 'pixel', tests: [mk('AB', 0), mk('AB-mobile', 1)] }], suites: [] }] }));
    const cwd = process.cwd();
    try {
      process.chdir(root);
      const a = readRunAttempts('SNG', 'AB', 0)!;
      expect(a.map(x => x.platform + ':' + x.retry)).toEqual(['desktop:0', 'mobile:1']);
      expect(a[0].errors).toEqual(['bad']);
      expect(a[0].screenshotPaths).toEqual([shot]);
    } finally { process.chdir(cwd); }
  });

  test('a phone-ratio screenshot is shrunk back to page pixels (1081 wide at 2.75 becomes 393)', async () => {
    const big = await sharp({ create: { width: 1081, height: 2000, channels: 3, background: '#888' } }).png().toBuffer();
    const small = await sharp(await toPagePixels(big, 2.75)).metadata();
    expect(small.width).toBe(393);
    expect(small.height).toBeLessThan(800);
    expect((await sharp(await toPagePixels(big, 1)).metadata()).width).toBe(1081);
    expect(await toPagePixels(Buffer.from('not an image'), 2.75)).toEqual(Buffer.from('not an image'));
  });
});

test.describe('FAIL evidence box', () => {
  const grey = () => sharp({ create: { width: 400, height: 300, channels: 3, background: '#888888' } }).png().toBuffer();
  const px = async (buf: Buffer, x: number, y: number) => {
    const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
    const i = (y * info.width + x) * info.channels;
    return [data[i], data[i + 1], data[i + 2]];
  };

  test('a box is drawn in the verdict colour; without one the picture is unchanged inside', async () => {
    const { annotateEvidence } = await import('../../src/evidence-annotate');
    const base = { verdict: 'fail' as const, date: '07/12/2026' };
    const plain = await annotateEvidence(await grey(), base);
    const boxed = await annotateEvidence(await grey(), { ...base, box: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 } });
    expect(plain.error).toBeNull();
    // border is 6px; the box edge sits at x = 6 + 100 on the image
    expect(await px(plain.buffer, 108, 150)).toEqual([0x88, 0x88, 0x88]);
    expect(await px(boxed.buffer, 108, 150)).toEqual([0xdc, 0x26, 0x26]);
    expect(await px(boxed.buffer, 200, 150)).toEqual([0x88, 0x88, 0x88]);
  });

  test('a missing, tiny or broken box is ignored', async () => {
    const { boxRect } = await import('../../src/evidence-annotate');
    expect(boxRect(null, 400, 300)).toBeNull();
    expect(boxRect({ x: 0.1, y: 0.1, width: 0, height: 0.5 }, 400, 300)).toBeNull();
    expect(boxRect({ x: NaN, y: 0, width: 1, height: 1 }, 400, 300)).toBeNull();
    expect(boxRect({ x: 0.5, y: 0.5, width: 0.9, height: 0.9 }, 400, 300)).toEqual({ left: 200, top: 150, width: 200, height: 150 });
  });
});
