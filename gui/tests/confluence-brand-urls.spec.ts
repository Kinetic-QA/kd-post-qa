/**
 * The Brands & GEO Mapping page's live-address table, read by the JIRA Checker.
 * Pure functions - no browser, no Confluence. Run: npx playwright test -c gui/tests/playwright.config.ts confluence-brand-urls
 */
import { test, expect } from '@playwright/test';
import { parseLiveUrls, findLiveUrl } from '../../src/confluence-brand-urls';

const PAGE = [
  'Brand-to-GEO mapping', 'Brand', 'Code', 'GEOs',
  'Genting Casino', 'GC', 'COM, ROW, ES, SE, DK',
  'Spin Genie', 'SNG', 'COM, ROW, EN-CA, FR-CA, ES, SE, ON, ON FR-CA',
  'Live site URLs (post-decommission)', 'Brand', 'GEO', 'URL',
  'Genting Casino', 'COM', 'https://www.gentingcasino.com/',
  'Genting Casino', 'ROW', 'https://www.gentingcasino.com/en-ROW/',
  'Spin Genie', 'EN-CA', 'https://www.spingenie.com/en-CA/',
  'Spin Genie', 'ON FR-CA', 'https://on.spingenie.ca/frca/',
].join('\n');

test.describe('Confluence live URLs', () => {
  test('reads each brand, market and address row, using the brand codes on the page', () => {
    const rows = parseLiveUrls(PAGE);
    expect(rows).toHaveLength(4);
    expect(findLiveUrl(rows, 'GC', 'COM')).toBe('https://www.gentingcasino.com/');
    expect(findLiveUrl(rows, 'gc', 'row')).toBe('https://www.gentingcasino.com/en-ROW/');
  });

  test('CA and EN-CA are the same market', () => {
    const rows = parseLiveUrls(PAGE);
    expect(findLiveUrl(rows, 'SNG', 'CA')).toBe('https://www.spingenie.com/en-CA/');
  });

  test('UK and COM are the same market where the page only has COM', () => {
    expect(findLiveUrl(parseLiveUrls(PAGE), 'GC', 'UK')).toBe('https://www.gentingcasino.com/');
  });

  test('a market the page does not list gives nothing, never a guess', () => {
    const rows = parseLiveUrls(PAGE);
    expect(findLiveUrl(rows, 'GC', 'IE')).toBeNull();
    expect(findLiveUrl(rows, 'SNG', 'UK, IE, ROW, ES')).toBeNull();
  });

  test('a multi-word market is read whole', () => {
    expect(findLiveUrl(parseLiveUrls(PAGE), 'SNG', 'ON FR-CA')).toBe('https://on.spingenie.ca/frca/');
  });
});
