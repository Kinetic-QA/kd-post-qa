/**
 * Unit tests for the post-check status moves (QA PIC standard, 2026-12-07):
 * a post-check starts on Approved or Production QA; on Approved the ticket moves
 * to Post Release QA while the check is done; at the end it goes to Closed,
 * whether the check passed or failed. The ids were read live from Jira on
 * 2026-12-07 — each exists only from one status.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts
 *
 * Pure logic — no browser, no Jira.
 */
import { test, expect } from '@playwright/test';
import { postCheckTransitionPlan, resolveTransition, startQaPlan, POST_CHECK_TRANSITION_IDS as ID } from '../jira-checker-support';

test.describe('post-check status moves', () => {
  test('Approved: moves to Post Release QA first, then closes from there', () => {
    expect(postCheckTransitionPlan('Approved')).toEqual({ start: ID.approvedToPostReleaseQa, startLabel: 'Post Release QA', close: ID.postReleaseQaToClosed });
  });

  test('Production QA: no start move, closes with Approved by QA (which lands in Closed)', () => {
    expect(postCheckTransitionPlan('Production QA')).toEqual({ start: null, close: ID.productionQaToClosed });
  });

  test('a ticket already in Post Release QA only needs closing', () => {
    expect(postCheckTransitionPlan('Post Release QA')).toEqual({ start: null, close: ID.postReleaseQaToClosed });
  });

  test('if the Post Release QA move fails on an Approved ticket, it is closed directly from Approved', () => {
    expect(postCheckTransitionPlan('Approved', true)).toEqual({ start: null, close: ID.approvedToClosed });
  });

  test('any other status gets no plan, so nothing is guessed', () => {
    for (const s of ['Ready For QA', 'In Review', 'Reopened', 'Closed', 'On Hold', '']) expect(postCheckTransitionPlan(s), s).toBeNull();
  });

  test('the ids match the ones read from Jira on 2026-12-07 unless overridden in .env', () => {
    if (Object.keys(process.env).some(k => k.startsWith('JIRA_TRANSITION_'))) return;
    expect(ID).toEqual({ approvedToPostReleaseQa: '181', postReleaseQaToClosed: '191', approvedToClosed: '111', productionQaToClosed: '121' });
  });
});

test.describe('status moves are looked up before they are sent', () => {
  const offered = [{ id: '181', name: 'Post Release QA' }, { id: '111', name: 'Released on production' }, { id: '141', name: 'To Do' }];

  test('the expected id is used when Jira still offers it under the expected name', () => {
    expect(resolveTransition(offered, '181')).toEqual({ id: '181' });
    expect(resolveTransition(offered, '111')).toEqual({ id: '111' });
  });

  test('if the id has changed but the name is unique, the new id is used', () => {
    expect(resolveTransition([{ id: '777', name: 'post release qa' }], '181')).toEqual({ id: '777' });
  });

  test('an id that now means something else is never sent', () => {
    const r = resolveTransition([{ id: '181', name: 'Cancelled' }], '181');
    expect('error' in r && r.error).toContain('"Post Release QA"');
    expect('error' in r && r.error).toContain('"Cancelled"');
  });

  test('two moves with the expected name, or none, send nothing', () => {
    expect('error' in resolveTransition([{ id: '1', name: 'Closed' }, { id: '2', name: 'Closed' }], '191')).toBe(true);
    expect('error' in resolveTransition([], '71')).toBe(true);
  });

  test('an id set by the team that is not in the table is sent as given', () => {
    expect(resolveTransition(offered, '999')).toEqual({ id: '999' });
  });
});

test.describe('starting the QA (readiness gate, Intake Workflow 4.2)', () => {
  test('a pre-check on Ready For QA moves to In Review (id 71)', () => {
    const p = startQaPlan('Ready For QA', 'pre-check');
    expect(p).toMatchObject({ action: 'move', transitionId: '71', from: 'Ready For QA', to: 'In Review' });
  });

  test('an In Review pre-check is a resumed pass: no move', () => {
    expect(startQaPlan('In Review', 'pre-check').action).toBe('none');
  });

  test('any other status for a pre-check moves nothing and asks, naming the status', () => {
    for (const s of ['Approved', 'Dev Done', 'Production QA', 'Closed']) {
      const p = startQaPlan(s, 'pre-check');
      expect(p.action, s).toBe('ask');
      expect(p.message).toContain(s);
    }
  });

  test('a post-check on Approved moves to Post Release QA (181); Production QA and Post Release QA do not move', () => {
    expect(startQaPlan('Approved', 'post-check')).toMatchObject({ action: 'move', transitionId: '181', to: 'Post Release QA' });
    expect(startQaPlan('Production QA', 'post-check').action).toBe('none');
    expect(startQaPlan('Post Release QA', 'post-check').action).toBe('none');
  });

  test('a post-check on any other status moves nothing and asks', () => {
    for (const s of ['Ready For QA', 'In Review', 'Closed']) expect(startQaPlan(s, 'post-check').action, s).toBe('ask');
  });

  test('status text is matched without regard to case or spaces', () => {
    expect(startQaPlan('  ready for qa ', 'pre-check').action).toBe('move');
  });
});
