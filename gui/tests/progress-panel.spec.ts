/**
 * Unit tests for the pre-check progress panel's logic (rows, counts, footer).
 * Pure functions — no browser. Run: npx playwright test -c gui/tests/playwright.config.ts progress-panel
 */
import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
const L = createRequire(__filename)('../public/jira-review-logic.js');

type Row = { id: string; name: string; state: string; detail: string };
const withStates = (states: Record<string, string>): Row[] => L.progressRows().map((r: Row) => ({ ...r, state: states[r.id] ?? 'waiting' }));

test.describe('progress panel', () => {
  test('every row starts waiting, in the order the check runs', () => {
    const rows: Row[] = L.progressRows();
    expect(rows.map(r => r.id)).toEqual(['load', 'standards', 'scope', 'refs', 'vpn', 'status', 'questions', 'run']);
    expect(rows.every(r => r.state === 'waiting' && r.detail === 'Not started yet.')).toBe(true);
  });

  test('counts and bar follow the processed rows', () => {
    const s = L.progressSummary(withStates({ load: 'passed', standards: 'passed', scope: 'checking' }), { text: 'Checking brand, GEO and scope…' });
    expect(s.count).toBe('2 of 8 checks processed · 2 passed');
    expect(s.percent).toBe(25);
    expect(s.current).toBe('Checking brand, GEO and scope…');
    expect(s.footer).toBe('Initial check in progress · posting paused');
    expect(s.needsDecision).toBe(false);
  });

  test('when done, the footer says what needs a person and that nothing was posted', () => {
    const rows = withStates({ load: 'passed', standards: 'passed', scope: 'passed', refs: 'passed', vpn: 'confirm', status: 'passed', questions: 'passed', run: 'passed' });
    const s = L.progressSummary(rows, { done: true });
    expect(s.current).toBe('Done — preparatory checks finished, confirmation needed');
    expect(s.footer).toBe('7 passed · 1 needs confirmation · comment not posted');
    expect(s.needsDecision).toBe(true);
  });

  test('a problem is called a problem, and never reads as a clean finish', () => {
    const s = L.progressSummary(withStates({ load: 'passed', vpn: 'problem' }), { done: true });
    expect(s.current).toBe('Done — preparatory checks finished with problems');
    expect(s.count).toContain('1 problem');
  });

  const ready = (over: object = {}) => ({
    readiness: [
      { label: 'Jira description exists', level: 'ok', detail: 'A description is present.' },
      { label: 'No unresolved "To Follow" items', level: 'ok', detail: 'None.' },
      { label: 'Brand identified', level: 'ok', detail: 'SNG' },
      { label: 'GEO identified', level: 'ok', detail: 'AB' },
      { label: 'QA URL available', level: 'ok', detail: 'https://qa.example.com' },
      { label: 'Reference available', level: 'ok', detail: '1 attachment(s) on the ticket.' },
    ],
    scopePages: ['All pages'], ...over,
  });

  test('brand, GEO, scope and references read straight off the readiness list', () => {
    const r = L.scopeRefsRows(ready());
    expect(r.scope.state).toBe('passed');
    expect(r.refs.state).toBe('passed');
  });

  test('a warning needs confirmation and names the item; a failure is a problem', () => {
    const t = ready();
    t.readiness[5] = { label: 'Reference available', level: 'warn', detail: 'No attachment or link found.' };
    t.readiness[2] = { label: 'Brand identified', level: 'fail', detail: 'No brand.' };
    const r = L.scopeRefsRows(t);
    expect(r.refs).toMatchObject({ state: 'confirm' });
    expect(r.refs.detail).toContain('Reference available');
    expect(r.scope).toMatchObject({ state: 'problem' });
  });

  test('no named page or section asks for confirmation', () => {
    expect(L.scopeRefsRows(ready({ scopePages: [] })).scope.state).toBe('confirm');
  });
});
