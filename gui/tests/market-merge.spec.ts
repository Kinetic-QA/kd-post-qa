/**
 * A ticket that lists several markets is checked one market at a time but gets
 * ONE comment: it names every market and carries each market's items and failures.
 */
import { test, expect } from '@playwright/test';
import { tagMarket, mergeMarketSessions, PlaywrightCheckSession } from '../jira-checker';
import { commentPreviewText } from '../../src/jira-comment';

const session = (geo: string, over: Partial<PlaywrightCheckSession['testResult']> = {}): PlaywrightCheckSession => ({
  kind: 'playwright', testType: 'x', testFile: 'x.spec.ts', phase: 'pre-check', geo,
  checkItems: ['Footer link shown'], scopePages: ['Homepage'], platformsRun: ['desktop'],
  testResult: { success: true, testType: 'x', testFile: 'x', durationMs: 10, passed: 1, failed: 0, skipped: 0, errors: [], screenshotPaths: [`${geo}.png`], videoPaths: [], ...over },
});

test.describe('several markets, one comment', () => {
  test('the merged session names every market and tags each item with its market', () => {
    const uk = session('UK'); tagMarket(uk, 'UK');
    const ie = session('IE'); tagMarket(ie, 'IE');
    const merged = mergeMarketSessions(uk, ie);
    expect(merged.geo).toBe('UK, IE');
    expect(merged.checkItems).toEqual(['[UK] Footer link shown', '[IE] Footer link shown']);
    expect(merged.testResult.passed).toBe(2);
    expect(merged.testResult.screenshotPaths).toEqual(['UK.png', 'IE.png']);
    expect(merged.scopePages).toEqual(['Homepage']);
  });

  test('one failing market fails the whole comment and its error names the market', () => {
    const uk = session('UK'); tagMarket(uk, 'UK');
    const ie = session('IE', { success: false, passed: 0, failed: 1, errors: ['Footer link missing'] }); tagMarket(ie, 'IE');
    const merged = mergeMarketSessions(uk, ie);
    expect(merged.testResult.success).toBe(false);
    expect(merged.testResult.errors).toEqual(['[IE] Footer link missing']);
    const text = commentPreviewText(merged.testResult, merged.checkItems, 'pre-check', { geo: merged.geo, scopePages: merged.scopePages });
    expect(text).toContain('GEO: UK, IE');
    expect(text).toContain('[IE] Footer link missing');
  });

  test('three markets fold in one after another', () => {
    const all = ['UK', 'IE', 'ROW'].map(g => { const s = session(g); tagMarket(s, g); return s; });
    const merged = all.reduce((a, b) => mergeMarketSessions(a, b));
    expect(merged.geo).toBe('UK, IE, ROW');
    expect(merged.checkItems).toHaveLength(3);
  });
});

import { tagVisualMarket, mergeVisualSessions } from '../jira-checker';
import type { VisualCompareResult } from '../visual-compare';

test.describe('several markets, one image-comparison comment', () => {
  const vis = (geo: string, over: Partial<VisualCompareResult> = {}) => ({
    kind: 'visual' as const, visualKind: 'asset-vs-site' as const, phase: 'pre-check' as const, geo,
    checkItems: ['Banner matches'], scopePages: ['Homepage'], siteBuffers: [], siteUrl: `https://x/${geo}`,
    result: { status: 'matched', bestFrameIndex: 0, boundingBox: null, breakdown: [{ field: 'Headline', assetValue: 'A', siteValue: 'A', match: true }], findings: [], model: 'm', ...over } as VisualCompareResult,
  });

  test('every market is named, and one failing market fails the comment', () => {
    const uk = vis('UK'); tagVisualMarket(uk, 'UK');
    const ie = vis('IE', { status: 'issue_found', findings: [{ severity: 'major', title: 'Banner differs', description: 'Text is different.', location: 'hero' }] }); tagVisualMarket(ie, 'IE');
    const merged = mergeVisualSessions(uk, ie);
    expect(merged.geo).toBe('UK, IE');
    expect(merged.result.status).toBe('issue_found');
    expect(merged.result.findings.map(f => f.title)).toEqual(['[IE] Banner differs']);
    expect(merged.result.breakdown.map(r => r.field)).toEqual(['[UK] Headline', '[IE] Headline']);
    expect(merged.markets).toHaveLength(2);
  });

  test('all markets matching stays a pass', () => {
    const a = vis('UK'); tagVisualMarket(a, 'UK');
    const b = vis('ROW'); tagVisualMarket(b, 'ROW');
    const c = vis('ES'); tagVisualMarket(c, 'ES');
    const merged = mergeVisualSessions(mergeVisualSessions(a, b), c);
    expect(merged.result.status).toBe('matched');
    expect(merged.geo).toBe('UK, ROW, ES');
    expect(merged.markets).toHaveLength(3);
  });
});
