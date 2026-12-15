/**
 * Unit tests for two QA Lessons rulings (Standing Rules, 2026-12-01 pack):
 *   #28 — findings are observations, not instructions;
 *   #31 — a market the ticket lists but the brand's recorded list does not have
 *         is not checked, and Remarks says so in the standard's words.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts
 *
 * Pure logic — no browser, no Jira.
 */
import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { adviceSentences, adviceProblems } from '../finding-wording';
import { buildDecisions, listedMarkets, notCheckedMarketRemark } from '../jira-review-support';
import { buildReadiness } from '../jira-checker-support';
import { checkBugEdit, BugDraftEdit } from '../jira-checker-bug';
import { getBrandEntry } from '../../helpers/brand-urls';

const L = createRequire(__filename)('../public/jira-review-logic.js');

test.describe('#28 findings are observations, not instructions', () => {
  test('instructions and fixes are caught', () => {
    for (const s of [
      'Resize the banner to 1200×600.',
      'Please fix the CTA link.',
      'The developer should replace the asset.',
      'The image needs to be updated.',
      'Suggest changing the colour to match the design.',
      'We recommend restoring the old banner.',
      'To fix this, point the button at /promotions.',
    ]) expect(adviceSentences(s), s).not.toHaveLength(0);
  });

  test('plain observations and expected results are not flagged', () => {
    for (const s of [
      'The banner is 1320×660; the ticket specifies 1200×600.',
      'The CTA should open the Blazing Rainbows landing page.',
      'The button opens the Promotions page instead of the registration page.',
      'Updated copy is shown on desktop but not on mobile.',
      'The page returns HTTP 404.',
      'The header is missing the 18+ logo that the content doc lists.',
    ]) expect(adviceSentences(s), s).toHaveLength(0);
  });

  test('only the offending sentence is returned', () => {
    expect(adviceSentences('The CTA is missing. Please add it back. The footer is fine.')).toEqual(['Please add it back.']);
  });

  test('a field with advice becomes one plain problem line that names the field', () => {
    const p = adviceProblems({ 'Actual Result': 'The logo is blurry. Replace the file.', 'Impact/Notes': 'None' });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain('"Actual Result"');
    expect(p[0]).toContain('#28');
  });

  const edit = (over: Partial<BugDraftEdit['sections']>): BugDraftEdit => ({
    summary: 'SC UK - Homepage Banner - CTA opens the wrong page',
    sections: {
      summaryOfBug: 'The CTA opens the Promotions page.', affectedGeo: 'UK', affectedPlatform: 'Desktop',
      affectedPages: 'Homepage', environment: 'Live', stepsToReplicate: '1. Go to https://www.example.com/',
      actualResult: 'The CTA opens the Promotions page.', expectedResult: 'The CTA should open the registration page.',
      impactNotes: 'None', ccQaTeam: 'QA Team', ...over,
    },
    priority: 'Normal', assigneeAccountId: 'abc', fixVersionId: '1', affectsVersionId: '2', labels: ['2.1-post'],
  });

  test('a new bug ticket draft is blocked when Actual Result or Impact/Notes tell the developer what to do', () => {
    expect(checkBugEdit('SC', edit({})).problems).toEqual([]);
    expect(checkBugEdit('SC', edit({ actualResult: 'The CTA opens Promotions. Change it to the registration page.' })).problems.join(' ')).toContain('Actual Result');
    expect(checkBugEdit('SC', edit({ impactNotes: 'The developer should check the link.' })).problems.join(' ')).toContain('Impact/Notes');
  });

  test('Expected Result may say what should happen', () => {
    expect(checkBugEdit('SC', edit({ expectedResult: 'The CTA should redirect users to the registration page.' })).problems).toEqual([]);
  });
});

test.describe('#31 markets the ticket lists but the recorded list does not have', () => {
  test('markets are read only from an explicit GEO/Market line', () => {
    expect(listedMarkets('GEOs: UK, IE and DE\nSomething else')).toEqual(['UK', 'IE', 'DE']);
    expect(listedMarkets('**Affected GEO** - COM / CA')).toEqual(['COM', 'CA']);
    expect(listedMarkets('Market: ALL')).toEqual([]);
    expect(listedMarkets('The DE team and the UK team agree.')).toEqual([]);
  });

  test('Ice36 records UK, COM, IE, CA, ES and DK — DE is not on the list', () => {
    const unrecorded = listedMarkets('GEOs: UK, COM, IE, CA, ES, DK, DE').filter(m => getBrandEntry('I36', m) === null);
    expect(unrecorded).toEqual(['DE']);
  });

  test('the Remarks line uses the standard\'s own words', () => {
    expect(notCheckedMarketRemark('I36', ['DE'])).toBe('DE is listed in the ticket but is not on the recorded Ice36 GEO list, so it was not checked.');
    expect(notCheckedMarketRemark('I36', ['DE', 'PL'])).toBe('DE and PL are listed in the ticket but are not on the recorded Ice36 GEO list, so they were not checked.');
  });

  const input = {
    description: 'The CTA should redirect to https://qa.ice36.com/ on desktop.', comments: [], brand: 'I36', geo: 'UK',
    marketRecorded: true, requiredPlatforms: ['desktop'] as Array<'desktop' | 'mobile'>,
    checkedPlatforms: ['desktop'] as Array<'desktop' | 'mobile'>, hasCheckableStatements: true,
  };

  test('a listed market that is not recorded raises one question carrying the Remarks line', () => {
    const d = buildDecisions({ ...input, otherUnrecordedMarkets: ['DE'] });
    expect(d.map(x => x.id)).toEqual(['market-not-recorded']);
    expect(d[0].notCheckedRemark).toBe('DE is listed in the ticket but is not on the recorded Ice36 GEO list, so it was not checked.');
    expect(buildDecisions({ ...input, otherUnrecordedMarkets: [] })).toEqual([]);
  });

  test('choosing "Do not check" puts the standard\'s sentence in Remarks; checking anyway does not', () => {
    const d = buildDecisions({ ...input, otherUnrecordedMarkets: ['DE'] })[0];
    expect(L.remarksFromDecisions([{ ...d, answer: d.options[0], unresolved: false }], 'The reviewer'))
      .toEqual(['DE is listed in the ticket but is not on the recorded Ice36 GEO list, so it was not checked.']);
    const other = L.remarksFromDecisions([{ ...d, answer: d.options[1], unresolved: false }], 'The reviewer');
    expect(other).toHaveLength(0);
  });

  test('Ice36 tickets get the "switch market from the sidebar" reminder; other brands do not', () => {
    const base = { description: 'A description long enough.', attachmentCount: 0, phase: 'pre-check' as const, status: 'Ready For QA', geo: 'IE', envUrl: 'https://qa.ice36.com/en-IE/' };
    expect(buildReadiness({ ...base, brand: 'I36' }).map(r => r.label)).toContain('Ice36 market confirmed');
    expect(buildReadiness({ ...base, brand: 'SC' }).map(r => r.label)).not.toContain('Ice36 market confirmed');
  });

  test('links written on the ticket (description or comments) count as the reference and as a fallback URL', () => {
    const base = { description: 'A description long enough, no link here.', attachmentCount: 0, phase: 'pre-check' as const, status: 'Ready For QA', brand: 'SC', geo: 'UK' };
    const none = buildReadiness({ ...base, envUrl: null });
    expect(none.find(r => r.label === 'QA URL available')?.level).toBe('fail');
    expect(none.find(r => r.label === 'Reference available')?.level).toBe('warn');
    const withLinks = buildReadiness({ ...base, envUrl: null, ticketUrls: ['https://qa.example.com/page'] });
    expect(withLinks.find(r => r.label === 'QA URL available')?.level).toBe('warn');
    expect(withLinks.find(r => r.label === 'QA URL available')?.detail).toContain('https://qa.example.com/page');
    expect(withLinks.find(r => r.label === 'Reference available')).toMatchObject({ level: 'ok' });
  });
});
