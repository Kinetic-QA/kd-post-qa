/**
 * Unit tests for the JIRA Checker review page: ticket-key parsing, when a
 * "Decision needed" question appears, when posting is allowed, how a recheck
 * replaces only the findings an answer affects, and the saved-run store.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts
 *
 * Pure logic — no browser, no Jira.
 */
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { createRequire } from 'module';
import { buildDecisions, detectPlatforms, extractUrls, READY_FOR_QA_JQL } from '../jira-review-support';
import { isValidKey, listRecent, readTicket, saveRun, MAX_RUNS_PER_TICKET } from '../jira-review-store';

// The page logic is a browser file shared with these tests.
const L = createRequire(__filename)('../public/jira-review-logic.js');

const baseInput = {
  description: 'The CTA should redirect to https://qa.example.com/register on desktop and mobile.',
  comments: [] as Array<{ id: string; author: string; created: string; text: string; isQa: boolean }>,
  brand: 'SC', geo: 'UK', marketRecorded: true,
  requiredPlatforms: ['desktop', 'mobile'] as Array<'desktop' | 'mobile'>,
  checkedPlatforms: ['desktop', 'mobile'] as Array<'desktop' | 'mobile'>,
  hasCheckableStatements: true,
};

test.describe('ticket key parsing (quick check)', () => {
  test('accepts a key, a lowercase key and a Jira link', () => {
    expect(L.extractKey('SC-1023')).toEqual({ key: 'SC-1023' });
    expect(L.extractKey('  sc-1023 ')).toEqual({ key: 'SC-1023' });
    expect(L.extractKey('https://prime-online.atlassian.net/browse/ICE36-609?focusedCommentId=1')).toEqual({ key: 'ICE36-609' });
    expect(L.extractKey('https://prime-online.atlassian.net/jira/software/projects/SNG/boards/1?selectedIssue=SNG-1538')).toEqual({ key: 'SNG-1538' });
  });

  test('rejects empty and invalid input with a plain message', () => {
    expect(L.extractKey('').error).toMatch(/Enter a ticket key/);
    expect(L.extractKey('hello').error).toMatch(/does not contain a ticket key/);
    expect(L.extractKey('SC1023').error).toBeTruthy();
    expect(L.extractKey('1023-SC').error).toBeTruthy();
    expect(L.extractKey('please look at SC-1 tomorrow').error).toBeTruthy();
  });
});

test.describe('when a question is asked (Decision needed)', () => {
  test('a clean ticket raises none', () => {
    expect(buildDecisions(baseInput)).toEqual([]);
  });

  test('different links in the description and the latest comment', () => {
    const d = buildDecisions({
      ...baseInput,
      comments: [
        { id: '1', author: 'PO', created: '2026-12-01T09:00:00Z', text: 'Use https://qa.example.com/promotions instead', isQa: false },
        { id: '2', author: 'QA', created: '2026-12-01T10:00:00Z', text: 'Pre-Checked (1 December 2026) https://other.example.com', isQa: true },
      ],
    });
    expect(d.map(x => x.id)).toEqual(['destination-conflict']);
    expect(d[0].options[0]).toContain('https://qa.example.com/register');
    expect(d[0].options[1]).toContain('https://qa.example.com/promotions');
    expect(d[0].needsRecheck).toBe(true);
  });

  test('the same link in both places is not a conflict, and a QA comment never counts', () => {
    expect(buildDecisions({
      ...baseInput,
      comments: [{ id: '1', author: 'PO', created: '2026-12-01T09:00:00Z', text: 'See https://qa.example.com/register/', isQa: false }],
    })).toEqual([]);
  });

  test('a missing or "to follow" expected result', () => {
    expect(buildDecisions({ ...baseInput, description: 'Update the banner.', hasCheckableStatements: false }).map(x => x.id)).toContain('missing-criteria');
    expect(buildDecisions({ ...baseInput, description: baseInput.description + ' Copy to follow.' }).map(x => x.id)).toContain('missing-criteria');
  });

  test('desktop and mobile named, only desktop checked: hard gate question', () => {
    const d = buildDecisions({ ...baseInput, checkedPlatforms: ['desktop'] });
    expect(d.map(x => x.id)).toEqual(['platform-unchecked']);
    expect(d[0].question).toContain('mobile was not checked');
  });

  test('one platform named, one checked: no question', () => {
    expect(buildDecisions({ ...baseInput, requiredPlatforms: ['desktop'], checkedPlatforms: ['desktop'] })).toEqual([]);
  });

  test('a market not on the recorded list', () => {
    expect(buildDecisions({ ...baseInput, geo: 'DE', marketRecorded: false }).map(x => x.id)).toEqual(['market-not-recorded']);
  });

  test('a question never tells a developer how to fix anything', () => {
    const all = buildDecisions({
      ...baseInput, description: 'Update.', hasCheckableStatements: false, checkedPlatforms: ['desktop'], marketRecorded: false,
      comments: [{ id: '1', author: 'PO', created: '2026-12-01T09:00:00Z', text: 'https://a.example.com', isQa: false }],
    });
    expect(all.length).toBeGreaterThan(2);
    for (const d of all) expect(`${d.question} ${d.why}`).not.toMatch(/\b(fix|change it to|should be changed)\b/i);
  });
});

test.describe('platform and link detection', () => {
  test('only the platforms the ticket names', () => {
    expect(detectPlatforms('Check on desktop')).toEqual(['desktop']);
    expect(detectPlatforms('Desktop and Mobile')).toEqual(['desktop', 'mobile']);
    expect(detectPlatforms('Change the banner')).toEqual([]);
  });
  test('links lose trailing punctuation and are not repeated', () => {
    expect(extractUrls('See https://a.example.com/x, and https://a.example.com/x.')).toEqual(['https://a.example.com/x']);
  });
});

test.describe('posting is allowed only when nothing is open', () => {
  const answered = (over: Record<string, unknown> = {}) => ({ id: 'd', question: 'Which link. Why', answer: 'Use X', unresolved: false, needsRecheck: false, ...over });
  const run = (over: Record<string, unknown> = {}) => ({ state: 'ready', commentDraft: 'Pre-Checked', decisions: [], ...over });

  test('no run, still running, already posted, or a saved result', () => {
    expect(L.evaluateGate(null).canPost).toBe(false);
    expect(L.evaluateGate(run({ state: 'running' })).canPost).toBe(false);
    expect(L.evaluateGate(run({ state: 'posted' })).canPost).toBe(false);
    expect(L.evaluateGate(run(), { saved: true }).reasons[0]).toMatch(/saved result/);
  });

  test('an unanswered or unresolved decision keeps posting paused, with the reason', () => {
    const open = L.evaluateGate(run({ decisions: [answered({ answer: '' })] }));
    expect(open.canPost).toBe(false);
    expect(open.reasons[0]).toMatch(/Decision needed/);
    const left = L.evaluateGate(run({ decisions: [answered({ unresolved: true })] }));
    expect(left.canPost).toBe(false);
    expect(left.reasons[0]).toMatch(/Left unresolved/);
  });

  test('an answer that needs a recheck blocks until the recheck has run', () => {
    const pending = L.evaluateGate(run({ decisions: [answered({ needsRecheck: true })] }));
    expect(pending.canPost).toBe(false);
    expect(pending.reasons[0]).toMatch(/Recheck the affected check/);
    expect(L.evaluateGate(run({ decisions: [answered({ needsRecheck: true, recheckedAt: '2026-12-02T10:00:00Z' })] })).canPost).toBe(true);
  });

  test('everything answered and no draft problem: ready', () => {
    expect(L.evaluateGate(run({ decisions: [answered()] }))).toEqual({ canPost: true, reasons: [] });
    expect(L.evaluateGate(run({ commentDraft: '' })).canPost).toBe(false);
  });
});

test.describe('answers', () => {
  test('an option, or a non-blank typed answer, or "leave unresolved"', () => {
    expect(L.validateAnswer('', '')).toBeTruthy();
    expect(L.validateAnswer('custom', '   ')).toBeTruthy();
    expect(L.validateAnswer('custom', 'Use the promotions page')).toBeNull();
    expect(L.validateAnswer('Use X', '')).toBeNull();
    expect(L.validateAnswer('unresolved', '')).toBeNull();
  });
  test('the stored value', () => {
    expect(L.answerValue('custom', '  typed  ')).toBe('typed');
    expect(L.answerValue('unresolved', '')).toBe('Clarification still required');
    expect(L.answerValue('Use X', '')).toBe('Use X');
  });
  test('answers become plain third-person Remarks; unresolved ones are left out', () => {
    const lines = L.remarksFromDecisions([
      { id: 'platform-unchecked', answer: 'Mobile will be checked separately and confirmed', unresolved: false },
      { id: 'destination-conflict', answer: 'Use the description', unresolved: false },
      { id: 'missing-criteria', answer: 'Clarification still required', unresolved: true },
    ], 'The reviewer');
    expect(lines).toHaveLength(2);
    for (const l of lines) { expect(l).toMatch(/^(The reviewer|The description)/); expect(l).not.toMatch(/\b(I|my|you)\b/i); }
  });
});

test.describe('findings', () => {
  const check = { automatedSuccess: true, success: true, passed: 3, failed: 0, skipped: 0, errors: [], screenshots: [{ filename: 'a.png' }] };

  test('pass and fail come from the check; unverified readiness items stay "unable"', () => {
    const f = L.buildFindings({
      ticket: { readiness: [{ label: 'Reference available', level: 'warn', detail: 'No link' }, { label: 'Brand identified', level: 'ok', detail: 'SC' }] },
      check, decisions: [], checkItems: ['CTA text matches'], checkTitle: 'Automated check: banner',
    });
    expect(f.map((x: { status: string }) => x.status)).toEqual(['passed', 'unable']);
    const failed = L.buildFindings({ ticket: {}, check: { ...check, automatedSuccess: false, failed: 1, errors: ['expected PLAY'] }, decisions: [] });
    expect(failed[0].status).toBe('issue');
    expect(failed[0].observed).toContain('expected PLAY');
  });

  test('a decision always has a finding to point at, and it is not a pass', () => {
    const f = L.buildFindings({
      ticket: { readiness: [] }, check, checkItems: [],
      decisions: [{ id: 'platform-unchecked', question: 'q', why: 'w', affectsFindingIds: ['platform-coverage'] }],
    });
    expect(f.find((x: { id: string }) => x.id === 'platform-coverage').status).toBe('unable');
  });

  test('re-test issues follow the fixed marks', () => {
    const f = L.buildFindings({ ticket: {}, check: { ...check, retest: { flagged: ['A', 'B'], fixed: [true, false] } }, decisions: [] });
    expect(f.filter((x: { id: string }) => x.id.startsWith('retest-')).map((x: { status: string }) => x.status)).toEqual(['passed', 'issue']);
  });

  test('a recheck replaces only the findings the answer affects', () => {
    const before = [
      { id: 'automated-check', status: 'issue', title: 'A' },
      { id: 'readiness-criteria', status: 'unable', title: 'C' },
      { id: 'other', status: 'passed', title: 'O' },
    ];
    const fresh = [{ id: 'automated-check', status: 'passed', title: 'A' }, { id: 'other', status: 'issue', title: 'O' }];
    const merged = L.mergeFindings(before, fresh, ['automated-check']);
    expect(merged.find((x: { id: string }) => x.id === 'automated-check').status).toBe('passed');
    expect(merged.find((x: { id: string }) => x.id === 'other').status).toBe('passed');            // untouched
    expect(merged.find((x: { id: string }) => x.id === 'readiness-criteria').status).toBe('unable');  // an answer alone never passes it
  });

  test('summary, outcome and phase wording', () => {
    expect(L.summarizeFindings([{ status: 'issue' }, { status: 'unable' }, { status: 'passed' }])).toBe('1 issue · 1 unable to verify · 1 passed');
    expect(L.outcomeOf([{ status: 'passed' }])).toBe('passed');
    expect(L.outcomeOf([{ status: 'passed' }, { status: 'unable' }])).toBe('attention');
    expect(L.phaseLabel('pre-check', false)).toBe('pre-check');
    expect(L.phaseLabel('post-check', true)).toBe('live re-test');
  });
});

test.describe('saved runs', () => {
  let dir: string;
  test.beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-review-')); });
  test.afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  const meta = { key: 'SC-1023', title: 'Update promotion banner', jiraStatus: 'Ready For QA', phase: 'pre-check' };

  test('a recheck keeps the earlier run; newest first; same id replaces', () => {
    saveRun(meta, { id: 'r1', startedAt: '2026-12-01T10:00:00Z', summary: '1 issue' }, dir);
    saveRun(meta, { id: 'r2', startedAt: '2026-12-02T10:00:00Z', summary: '2 passed' }, dir);
    saveRun(meta, { id: 'r2', startedAt: '2026-12-02T10:00:00Z', summary: '3 passed' }, dir);
    const t = readTicket('SC-1023', dir)!;
    expect(t.runs.map(r => r.id)).toEqual(['r2', 'r1']);
    expect(t.runs[0].summary).toBe('3 passed');
  });

  test('survives a "restart" (a fresh read) and feeds Recent checks with date and result', () => {
    saveRun(meta, { id: 'r1', startedAt: '2026-12-01T10:00:00Z', finishedAt: '2026-12-01T10:05:00Z', summary: '1 issue', state: 'ready' }, dir);
    const recent = listRecent(12, dir);
    expect(recent).toHaveLength(1);
    expect(recent[0]).toMatchObject({ key: 'SC-1023', summary: '1 issue', lastRunAt: '2026-12-01T10:05:00Z' });
  });

  test('keeps a bounded history', () => {
    for (let i = 0; i < MAX_RUNS_PER_TICKET + 5; i++) saveRun(meta, { id: `r${i}`, startedAt: new Date(2026, 11, 1, 0, i).toISOString() }, dir);
    expect(readTicket('SC-1023', dir)!.runs).toHaveLength(MAX_RUNS_PER_TICKET);
  });

  test('an invalid key can never name a file', () => {
    expect(isValidKey('SC-1023')).toBe(true);
    expect(isValidKey('../../etc/passwd')).toBe(false);
    expect(isValidKey('sc-1023')).toBe(false);
    expect(() => saveRun({ ...meta, key: '../x' }, { id: 'r' }, dir)).toThrow();
  });

  test('a damaged file reads as no history, not a crash', () => {
    fs.mkdirSync(path.join(dir, 'data', 'jira-reviews'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'data', 'jira-reviews', 'SC-1023.json'), '{not json');
    expect(readTicket('SC-1023', dir)).toBeNull();
    expect(listRecent(12, dir)).toEqual([]);
  });
});

test('the queue search is the agreed read-only Ready For QA query', () => {
  expect(READY_FOR_QA_JQL).toBe('status = "Ready For QA" ORDER BY updated DESC');
});
