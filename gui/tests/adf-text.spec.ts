/**
 * Jira's rich text turned into plain text. A table must keep its cells apart, so a link in one
 * cell is never glued to the text of the next one. Run: npx playwright test -c gui/tests/playwright.config.ts adf-text
 */
import { test, expect } from '@playwright/test';
import { adfToText } from '../../src/jira-client';
import { extractUrls } from '../jira-review-support';

const para = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const cell = (t: string) => ({ type: 'tableCell', content: [para(t)] });
const row = (...cells: string[]) => ({ type: 'tableRow', content: cells.map(cell) });
const table = (...rows: unknown[]) => ({ type: 'table', content: rows });

test.describe('adfToText', () => {
  test('table cells are kept apart, so a link does not swallow the next cell', () => {
    const doc = { type: 'doc', content: [table(
      row('8', 'Canonical', 'https://www.gamblingzone.com/es/casino/nuevos/'),
      row('9', 'hreflang', 'es-ES'),
    )] };
    const text = adfToText(doc);
    expect(text).toBe('8 | Canonical | https://www.gamblingzone.com/es/casino/nuevos/\n9 | hreflang | es-ES');
    expect(extractUrls(text)).toEqual(['https://www.gamblingzone.com/es/casino/nuevos/']);
  });

  test('a line break stays a line break', () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: [
      { type: 'text', text: 'Market: UK' }, { type: 'hardBreak' }, { type: 'text', text: 'Page: Home' },
    ] }] };
    expect(adfToText(doc)).toBe('Market: UK\nPage: Home');
  });

  test('plain paragraphs and lists read as before', () => {
    const doc = { type: 'doc', content: [para('One'), { type: 'bulletList', content: [{ type: 'listItem', content: [para('Two')] }] }] };
    expect(adfToText(doc)).toBe('One\n- Two');
  });
});
