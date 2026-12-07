// JIRA Checker review page — the pure rules behind it (no network, no files),
// so they can be unit-tested. The page asks the person a question only when
// one of these rules finds something the checker cannot settle on its own:
//   a) the description and the latest comment point to different links;
//   b) the ticket gives no expected result (or says it is still to follow);
//   c) the ticket names desktop and mobile but only one was checked;
//   d) a market the ticket lists is not on the recorded brand/GEO list (Standing
//      Rules #31 — it is not checked, and Remarks says so in the standard's words).
// A question never changes what the ticket says — an answer only tells the
// check what to use as its baseline.

// The one read-only search behind the "Load queue" button. It is never run on
// page load or on a timer (AGENT-STANDARDS.md §5) — only when the person clicks.
export const READY_FOR_QA_JQL = 'status = "Ready For QA" ORDER BY updated DESC';

// Confluence pages re-read at the start of every run (CLAUDE.md core standards,
// plus the pages the ticket interpreter and the Create-issue popup load).
export const REVIEW_STANDARDS_PAGES: Array<{ id: string; title: string }> = [
  { id: '281935875', title: 'QA Reporting Protocols & Guidelines 2026' },
  { id: '291209218', title: 'Bug Ticket Standard' },
  { id: '282001429', title: 'QA Lessons — Standing Rules' },
  { id: '281739267', title: 'QA Role & Working Conventions' },
  { id: '281870363', title: 'Kinetic Digital — Brands & GEO Mapping' },
  { id: '298385411', title: 'QA Test Intake Workflow (draft)' },
  { id: '288980995', title: 'Post-Check Standard' },
];

// ── Markets listed on a ticket ──────────────────────────────────────────────

// The market codes a ticket lists on a "GEO:", "GEOs:", "Market:" or "Affected
// GEO" line, e.g. "GEOs: UK, IE, DE" or "Market - COM / CA". Only an explicit
// label is read; the code is never guessed from prose.
const MARKET_LINE = /(?:^|\n)[\s*_#>-]*(?:affected\s+)?(?:geos?|markets?)\b[^:\n–-]*[:–-]\s*([^\n]+)/gi;
const NOT_A_MARKET = new Set(['ALL', 'TBC', 'TBD', 'N/A', 'NA', 'ANY', 'BOTH', 'GEO', 'GEOS']);

export function listedMarkets(description: string): string[] {
  const out: string[] = [];
  for (const m of String(description ?? '').matchAll(MARKET_LINE)) {
    for (const raw of m[1].split(/[,/&+;]|\band\b/i)) {
      const code = raw.replace(/[()*_.]/g, '').trim().toUpperCase();
      if (/^[A-Z]{2,3}(-[A-Z]{2})?$/.test(code) && !NOT_A_MARKET.has(code) && !out.includes(code)) out.push(code);
    }
  }
  return out;
}

// How the comment's Remarks names a brand ("recorded Ice36 GEO list").
const BRAND_NAMES: Record<string, string> = { I36: 'Ice36' };

// The Remarks line Standing Rules #31 prescribes for a listed market that is
// not on the recorded list: "DE is listed in the ticket but is not on the
// recorded Ice36 GEO list, so it was not checked."
export function notCheckedMarketRemark(brand: string, markets: string[]): string {
  const name = BRAND_NAMES[brand.toUpperCase()] ?? brand;
  const list = markets.length > 1 ? `${markets.slice(0, -1).join(', ')} and ${markets[markets.length - 1]} are` : `${markets[0]} is`;
  return `${list} listed in the ticket but ${markets.length > 1 ? 'are' : 'is'} not on the recorded ${name} GEO list, so ${markets.length > 1 ? 'they were' : 'it was'} not checked.`;
}

export type ReviewPlatform = 'desktop' | 'mobile';

// Which platforms the ticket names. Only the ones it actually names count —
// nothing is assumed (QA Role & Working Conventions §4: the ticket decides).
export function detectPlatforms(text: string): ReviewPlatform[] {
  const out: ReviewPlatform[] = [];
  if (/\bdesktop\b/i.test(text)) out.push('desktop');
  if (/\bmobile\b|\bhandheld\b|\bandroid\b|\bios\b|\biphone\b/i.test(text)) out.push('mobile');
  return out;
}

const URL_RE = /https?:\/\/[^\s)>\]"']+/gi;

export function extractUrls(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(URL_RE)) seen.add(m[0].replace(/[.,;:]+$/, ''));
  return [...seen];
}

const norm = (u: string) => u.replace(/\/+$/, '').toLowerCase();

export interface ReviewComment { id: string; author: string; created: string; text: string; isQa: boolean }

export interface ReviewDecision {
  id: string;
  question: string;
  why: string;
  options: string[];
  affectsFindingIds: string[];
  // True when the answer should be followed by a recheck before posting.
  needsRecheck: boolean;
  // Market question only: the Remarks line to post if "Do not check" is chosen.
  notCheckedRemark?: string;
}

export interface DecisionInput {
  description: string;
  comments: ReviewComment[];          // oldest first, as Jira returns them
  brand?: string;
  geo?: string;
  marketRecorded: boolean;            // is brand+geo on the Brands & GEO Mapping list?
  otherUnrecordedMarkets?: string[];  // other markets the ticket lists that are not on that list
  requiredPlatforms: ReviewPlatform[];
  checkedPlatforms: ReviewPlatform[];
  hasCheckableStatements: boolean;    // did the interpreter find anything to verify?
}

const CRITERIA_WORDING = /\b(should|must|expected|acceptance|criteria|display(s|ed)?|show(s|n)?|redirect(s)?)\b/i;
const TO_FOLLOW = /\b(to follow|tbc|tbd|to be confirmed|to be decided)\b/i;

export function buildDecisions(i: DecisionInput): ReviewDecision[] {
  const decisions: ReviewDecision[] = [];

  // a) Description and latest (non-QA) comment give different links.
  const descUrls = extractUrls(i.description);
  const latest = [...i.comments].reverse().find(c => !c.isQa && extractUrls(c.text).length > 0);
  if (latest && descUrls.length > 0) {
    const commentUrls = extractUrls(latest.text);
    const known = new Set(descUrls.map(norm));
    const newer = commentUrls.filter(u => !known.has(norm(u)));
    if (newer.length > 0) {
      decisions.push({
        id: 'destination-conflict',
        question: 'The description and the latest comment give different links. Which should this check use as the baseline?',
        why: `Description: ${descUrls.join(', ')}\nLatest comment (${latest.author}, ${latest.created.slice(0, 10)}): ${commentUrls.join(', ')}`,
        options: [`Use the description: ${descUrls[0]}`, `Use the latest comment: ${newer[0]}`],
        affectsFindingIds: ['automated-check'],
        needsRecheck: true,
      });
    }
  }

  // b) No stated expected result, or it is marked as still to follow.
  if (!i.hasCheckableStatements || !CRITERIA_WORDING.test(i.description) || TO_FOLLOW.test(i.description)) {
    decisions.push({
      id: 'missing-criteria',
      question: 'The ticket does not give a complete expected result, or marks part of it as still to follow. What should this check use as its baseline?',
      why: TO_FOLLOW.test(i.description)
        ? 'The description contains wording such as "to follow" or "TBC".'
        : 'The description has no expected-result wording the checker could turn into a statement to verify.',
      options: ['Use the approved reference attached to the ticket', 'Keep this as Unable to verify until the ticket owner clarifies'],
      affectsFindingIds: ['readiness-criteria'],
      needsRecheck: false,
    });
  }

  // c) Both platforms named, only one checked (QA Test Intake Workflow §3: hard gate).
  const missing = i.requiredPlatforms.filter(p => !i.checkedPlatforms.includes(p));
  if (i.requiredPlatforms.length > 1 && missing.length > 0) {
    decisions.push({
      id: 'platform-unchecked',
      question: `The ticket names ${i.requiredPlatforms.join(' and ')}, but ${missing.join(' and ')} was not checked. How should this be handled?`,
      why: `Where a ticket names desktop and mobile, nothing is posted until both are checked, unless the ticket itself says mobile is not a priority. Checked: ${i.checkedPlatforms.join(', ') || 'none'}.`,
      options: [`I will check ${missing.join(' and ')} myself and confirm`, 'The ticket says mobile is not a priority (state where in my own answer)'],
      affectsFindingIds: ['platform-coverage'],
      needsRecheck: false,
    });
  }

  // d) Market not on the recorded list (Standing Rules #31 — not checked).
  const unrecorded = [...(i.geo && !i.marketRecorded ? [i.geo] : []), ...(i.otherUnrecordedMarkets ?? [])]
    .filter((m, n, all) => all.indexOf(m) === n);
  if (i.brand && unrecorded.length > 0) {
    const names = unrecorded.join(' and ');
    decisions.push({
      id: 'market-not-recorded',
      question: `${names} ${unrecorded.length > 1 ? 'are' : 'is'} listed on the ticket but ${unrecorded.length > 1 ? 'are' : 'is'} not on the recorded ${i.brand} market list. How should ${unrecorded.length > 1 ? 'they' : 'it'} be handled?`,
      why: 'The Brands & GEO Mapping page does not record this market for the brand, so there is no confirmed site to check.',
      options: [`Do not check ${names} and note that in Remarks`, `Check ${names} anyway on the URL I provide`],
      affectsFindingIds: ['automated-check'],
      needsRecheck: false,
      notCheckedRemark: notCheckedMarketRemark(i.brand, unrecorded),
    });
  }

  return decisions;
}
