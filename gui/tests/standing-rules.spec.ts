/**
 * Unit tests for splitting the QA Lessons — Standing Rules page into numbered
 * rules for the ticket interpreter. Pure logic — no network.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts standing-rules
 */
import { test, expect } from '@playwright/test';
import { splitStandingRules, standingRulesForInterpreter } from '../../src/standing-rules';

const PAGE = [
  'Entry log',
  '- 2026-07-14 - source: x',
  '1. Pre-Check Checklist',
  'Open the game link.',
  '2. Pre-Check comment format - no bugs found',
  'Layout text.',
  '1. Heading line inside a rule',
  '2. Another numbered step inside a rule',
  '3. Ticket-stated values are the baseline',
  'A mismatch is a FAIL.',
  '4. Findings are observations, not instructions',
  'Say what was seen.',
].join('\n');

test.describe('standing rules split', () => {
  test('rules are found in sequence; lists inside a rule and the entry log are not rules', () => {
    const r = splitStandingRules(PAGE);
    expect(r.map(x => x.n)).toEqual([1, 2, 3, 4]);
    expect(r[1].body).toContain('1. Heading line inside a rule');
    expect(r[0].body).toBe('Open the game link.');
  });

  test('an empty or rule-less page gives nothing', () => {
    expect(splitStandingRules('')).toEqual([]);
    expect(standingRulesForInterpreter('just text')).toBeNull();
  });

  test('every title is in the index; comment-layout rules are index-only; new rules come in full', () => {
    const out = standingRulesForInterpreter(PAGE)!;
    for (const t of ['#1 Pre-Check Checklist', '#2 Pre-Check comment format', '#3 Ticket-stated', '#4 Findings']) expect(out).toContain(t);
    expect(out).not.toContain('Layout text.');
    expect(out).toContain('A mismatch is a FAIL.');
    expect(out).toContain('Say what was seen.');
  });

  test('a rule past the old 80,000-character cut is still reached', () => {
    const long = PAGE.replace('Open the game link.', 'x'.repeat(100000));
    expect(standingRulesForInterpreter(long)).toContain('#4 Findings are observations');
  });
});
