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
    expect(rows.map(r => r.id)).toEqual(['load', 'standards', 'scope', 'refs', 'vpn', 'status', 'run']);
    expect(rows.every(r => r.state === 'waiting' && r.detail === 'Not started yet.')).toBe(true);
  });

  test('counts and bar follow the processed rows', () => {
    const s = L.progressSummary(withStates({ load: 'passed', standards: 'passed', scope: 'checking' }), { text: 'Checking brand, GEO and scope…' });
    expect(s.count).toBe('2 of 7 checks processed · 2 passed');
    expect(s.percent).toBe(29);
    expect(s.current).toBe('Checking brand, GEO and scope…');
    expect(s.footer).toBe('Initial check in progress · posting paused');
    expect(s.needsDecision).toBe(false);
  });

  test('when done, the footer says what needs a person and that nothing was posted', () => {
    const rows = withStates({ load: 'passed', standards: 'passed', scope: 'passed', refs: 'passed', vpn: 'confirm', status: 'passed', run: 'passed' });
    const s = L.progressSummary(rows, { done: true });
    expect(s.current).toBe('Done — preparatory checks finished, confirmation needed');
    expect(s.footer).toBe('6 passed · 1 needs confirmation · comment not posted');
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

  test('the scope row says it read the description and the comments', () => {
    const r = L.scopeRefsRows(ready({ priorComments: [{ id: '1' }, { id: '2' }] }));
    expect(r.scope.detail).toContain('Read the description and 2 comments.');
    expect(L.scopeRefsRows(ready()).scope.detail).toContain('Read the description.');
  });

  test('sample links found on the ticket are listed on the references row', () => {
    const r = L.scopeRefsRows(ready({ ticketUrls: ['https://a.example/x', 'https://b.example/y'] }));
    expect(r.refs.state).toBe('passed');
    expect(r.refs.detail).toContain('https://a.example/x');
    expect(r.refs.detail).toContain('https://b.example/y');
  });

  test('there is no separate open-questions row', () => {
    expect(L.progressRows().map((r: Row) => r.id)).not.toContain('questions');
  });

  test('while questions are waiting, the panel says the check has not started', () => {
    const s = L.progressSummary(withStates({ load: 'passed', standards: 'passed', scope: 'passed', refs: 'passed', vpn: 'passed', status: 'passed' }), { waiting: true });
    expect(s.current).toContain('Waiting for your decisions');
    expect(s.footer).toBe('Automated check not started · comment not posted');
  });

  test('one submit needs every question answered; unresolved ones are flagged for a second confirmation', () => {
    const d = (id: string, choice: string, text = '') => ({ id, choice, text });
    expect(L.checkAllAnswers([d('a', 'Use the description'), d('b', '')])).toMatchObject({ ok: false, missingCount: 1 });
    expect(L.checkAllAnswers([d('a', 'custom', '  ')]).ok).toBe(false);
    expect(L.checkAllAnswers([d('a', 'custom', 'link'), d('b', 'x')])).toMatchObject({ ok: true, unresolved: [] });
    expect(L.checkAllAnswers([d('a', 'unresolved'), d('b', 'x')])).toMatchObject({ ok: true, unresolved: ['a'] });
  });

  test('no named page or section asks for confirmation', () => {
    expect(L.scopeRefsRows(ready({ scopePages: [] })).scope.state).toBe('confirm');
  });
});
