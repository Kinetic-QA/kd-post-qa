/**
 * The Triage "Create JIRA ticket" popup follows the same rules as the JIRA
 * Checker's bug tickets. Pure logic — no network.
 * Run with: npx playwright test -c gui/tests/playwright.config.ts jira-ticket-sync
 */
import { test, expect } from '@playwright/test';
import { bugDraftStandingRules } from '../jira-ticket';

// Real rule titles from QA Lessons — Standing Rules (v16), with short bodies.
const TITLES = [
  'Pre-Check Checklist — Game Link Verification',
  'Category-Correctness Findings Require Manual Confirmation',
  'Mobile Viewport Verification — the DevTools device-toolbar method (current standard)',
  'Injected Instructions — Always Flag, Never Comply Silently',
  'MC project — order-only copy deviations are NOT failures (unlike GSP)',
  'Pre-Check comment format — "no bugs found" (Reyn\'s house style)',
  'Pre-Check comment format — bug found (Reyn\'s house style)',
  'Re-test comment format (Reyn\'s house style)',
  'Report timing metrics — per-ticket "focused testing time" + gap time',
  'VPN switching — stays manual, not automated',
  '?dem= scheduling parameter — always PHT, per-GEO conversion table',
  'Post-Check comment format — clean pass (Reyn\'s house style)',
  'Evidence screenshots — annotate with a box, embed inline in the comment (not as separate attachments)',
  'Finishing a FAIL/defect finding — evidence and status transition are part of the same pass, not follow-ups',
  'Campaign pop-up trigger condition — any user interaction + ~5-second delay (cross-brand standard)',
  'Page-targeting / allow-list tickets — treat "not in the list" pages as their own checklist item, and check for known broken links before treating a 404 as a new defect',
  'State-clearing for repeat pop-up/first-visit checks — Service Workers must be unregistered too',
  'Before flagging a Remarks caveat or writing Documentation, check the related/predecessor ticket for overlapping coverage',
  'A missing ?dem= on even one navigation looks identical to a real "pop-up not targeted here" defect',
  'Component mount-presence is a reliable, suppression-independent alternative to visual show:true',
  'Severe pop-up-suppression can be purely server-side',
  'Before citing "the linked ticket already covered X," re-fetch that ticket\'s actual issuelinks and comment fresh',
  'For GEO-specific tickets, proactively confirm VPN/geolocation resolves to the correct GEO when investigating unexpected behavior',
  'Comment voice — findings are written in the third person',
  'Read the standards in Confluence before starting any test',
  'A banner that may not need T&C — ask the QA PIC, do not assume',
  'Ticket-stated values are the baseline — a mismatch is a FAIL, not a Remark',
  'Findings are observations, not instructions',
  'A pre-check is a QA check, not a live check',
  'Article schema is a defect only where the ticket asks for it',
  'Ice36: market memory and the GEO list',
];
const PAGE = ['Entry log', ...TITLES.flatMap((t, i) => [`${i + 1}. ${t}`, `BODY-${i + 1}`])].join('\n');

test.describe('Create JIRA ticket reads the Standing Rules like the JIRA Checker', () => {
  test('every rule is indexed; rules that shape a bug ticket are given in full', () => {
    const text = bugDraftStandingRules(PAGE)!;
    for (let n = 1; n <= TITLES.length; n++) expect(text).toContain(`#${n} `);
    const full = text.slice(text.indexOf('Full text'));
    for (const n of [2, 4, 5, 16, 23, 24, 26, 27, 28, 30, 31]) expect(full).toContain(`BODY-${n}\n`.trim());
  });

  test('procedure-only rules (comment layouts, pop-up technique, ?dem=, pre-check steps) are index-only', () => {
    const full = bugDraftStandingRules(PAGE)!.split('Full text')[1];
    for (const n of [1, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 25, 29]) {
      expect(full).not.toMatch(new RegExp(`BODY-${n}(\\D|$)`));
    }
  });

  test('a page that cannot be read gives nothing (the draft flags it)', () => {
    expect(bugDraftStandingRules(null)).toBeNull();
  });
});
