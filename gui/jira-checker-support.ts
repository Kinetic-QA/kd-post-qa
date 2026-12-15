// JIRA Checker support — read-only analysis the Checker runs before a pass:
// what prior QA comments say, whether the ticket is ready (Protocol §2.2), and
// whether this pass is a re-test (Standing Rules #8, Protocol §5.5/§5.6).
// Pure functions, no Jira calls — jira-checker.ts fetches, this interprets.
import * as fs from 'fs';
import * as path from 'path';
import type { JiraClient, JiraComment } from '../src/jira-client';
import { commentDate } from '../src/jira-comment';
import type { CheckPhase } from '../src/jira-comment';

// ── Prior QA comments ────────────────────────────────────────────────────────

export interface PriorQaComment {
  id: string;
  created: string;
  authorName: string;
  header: string;            // e.g. "Pre-Checked (16 October 2026)"
  phase: CheckPhase;
  verdict: 'pass' | 'fail' | 'unknown';
  flaggedIssues: string[];   // the defect bullets under a FAIL Overall Result
  text: string;
}

const QA_HEADER = /^(Pre|Post)-Checked\s*\(([^)]*)\)/i;

// Section lines that end the defect bullets under "Overall Result".
const SECTION_END = /^(Documentation|Remarks|Screen recording)\b/i;

export function parseQaComment(c: JiraComment): PriorQaComment | null {
  const lines = c.bodyText.split('\n').map(l => l.trim());
  const first = lines.find(l => l.length > 0) ?? '';
  const m = first.match(QA_HEADER);
  if (!m) return null;

  const resultIdx = lines.findIndex(l => /^Overall Result\b/i.test(l));
  let verdict: PriorQaComment['verdict'] = 'unknown';
  const flaggedIssues: string[] = [];
  if (resultIdx >= 0) {
    const after = lines.slice(resultIdx + 1);
    const verdictLine = after.find(l => l.length > 0) ?? '';
    if (/FAIL/i.test(verdictLine)) verdict = 'fail';
    else if (/PASS/i.test(verdictLine)) verdict = 'pass';
    if (verdict === 'fail') {
      for (const l of after) {
        if (SECTION_END.test(l)) break;
        if (l.startsWith('- ')) {
          // A FIXED tag only appears in a Documentation list; defensive strip.
          flaggedIssues.push(l.slice(2).replace(/\s*←\s*✅\s*FIXED\s*$/i, '').trim());
        }
      }
    }
  }

  return {
    id: c.id,
    created: c.created,
    authorName: c.authorName,
    header: first,
    phase: m[1].toLowerCase() === 'post' ? 'post-check' : 'pre-check',
    verdict,
    flaggedIssues: flaggedIssues.filter(Boolean),
    text: c.bodyText,
  };
}

export function parseQaComments(comments: JiraComment[]): PriorQaComment[] {
  return comments.map(parseQaComment).filter((c): c is PriorQaComment => c !== null);
}

// The date as the comment headers write it ("16 October 2026").
export function todayHeaderDate(now = new Date()): string {
  return commentDate(now);
}

// Headers written before the long format used DD/MM/YYYY — a pass posted
// earlier today in that style is still today's pass.
function legacyHeaderDate(now = new Date()): string {
  return now.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// One QA comment per pass: an existing comment from this account, for this
// phase, dated today, is the one to revise in place rather than duplicate.
export function findSamePassComment(
  comments: JiraComment[],
  myAccountId: string,
  phase: CheckPhase,
  today = todayHeaderDate(),
): PriorQaComment | null {
  for (const c of [...comments].reverse()) {
    if (c.authorAccountId !== myAccountId) continue;
    const q = parseQaComment(c);
    if (q && q.phase === phase && (q.header.includes(`(${today})`) || q.header.includes(`(${legacyHeaderDate()})`))) return q;
  }
  return null;
}

// ── Re-test detection ────────────────────────────────────────────────────────

export interface RetestInfo {
  variant: 'pre-check re-test' | 'live re-test';
  priorCommentId: string;
  priorHeader: string;
  flaggedIssues: string[];
}

// A re-test is a pass whose job is to check the issues an earlier QA comment
// flagged. Pre-check re-test: ticket back in Ready For QA after a pre-check
// FAIL. Live re-test: ticket in Production QA after a pre-check FAIL went
// live. A ticket whose latest QA comment is a post-check is a bug raised from
// a post-check — no re-test is run on those (Standing Rules #8).
export function detectRetest(status: string, phase: CheckPhase, qaComments: PriorQaComment[]): RetestInfo | null {
  const latest = qaComments[qaComments.length - 1];
  if (!latest || latest.phase !== 'pre-check' || latest.verdict !== 'fail' || latest.flaggedIssues.length === 0) {
    return null;
  }
  const s = status.toLowerCase();
  if (phase === 'pre-check' && s === 'ready for qa') {
    return { variant: 'pre-check re-test', priorCommentId: latest.id, priorHeader: latest.header, flaggedIssues: latest.flaggedIssues };
  }
  if (phase === 'post-check' && s === 'production qa') {
    return { variant: 'live re-test', priorCommentId: latest.id, priorHeader: latest.header, flaggedIssues: latest.flaggedIssues };
  }
  return null;
}

// ── Readiness checklist (Protocol §2.2) ──────────────────────────────────────

export type ReadinessLevel = 'ok' | 'warn' | 'fail';

export interface ReadinessItem {
  label: string;
  level: ReadinessLevel;
  detail: string;
}

export interface ReadinessInput {
  description: string;
  attachmentCount: number;
  phase: CheckPhase;
  status: string;
  brand: string | null;
  geo: string | undefined;
  envUrl: string | null; // QA URL for pre-check, live URL for post-check
  ticketUrls?: string[]; // every link written in the description and the comments (sample URLs)
}

const TO_FOLLOW = /\b(to follow|tbc|tbd|to be confirmed|to be advised)\b/i;
const HAS_LINK = /https?:\/\//i;

// Only what can be read straight off the ticket — the judgement calls in the
// Protocol's checklist (requirements match references, no ambiguity) stay with
// the QA engineer; the checklist surfaces what is checkable and leaves the
// "To Follow" decision (pause vs on hold) to a human.
export function buildReadiness(i: ReadinessInput): ReadinessItem[] {
  const items: ReadinessItem[] = [];
  const desc = i.description.trim();

  items.push(desc.length >= 20
    ? { label: 'Jira description exists', level: 'ok', detail: 'A description is present.' }
    : { label: 'Jira description exists', level: 'fail', detail: 'The description is empty or too short to tell what is being implemented.' });

  const toFollow = desc.match(TO_FOLLOW);
  items.push(toFollow
    ? { label: 'No unresolved "To Follow" items', level: 'warn', detail: `The description mentions "${toFollow[0]}" — confirm nothing is still pending before testing (Protocol §2.2: pause or on hold).` }
    : { label: 'No unresolved "To Follow" items', level: 'ok', detail: 'No "To Follow"/TBC/TBD wording found in the description.' });

  items.push(i.brand
    ? { label: 'Brand identified', level: 'ok', detail: i.brand }
    : { label: 'Brand identified', level: 'fail', detail: 'The ticket\'s Jira project does not map to a known brand.' });

  items.push(i.geo
    ? { label: 'GEO identified', level: 'ok', detail: i.geo }
    : { label: 'GEO identified', level: 'fail', detail: 'No GEO could be determined from the ticket.' });

  // Standing Rules #31: qa.ice36.com opens on the last market visited, so the
  // market has to be switched from the sidebar and confirmed before any check.
  if (i.brand === 'I36') {
    items.push({
      label: 'Ice36 market confirmed',
      level: 'warn',
      detail: 'Ice36 remembers the last market visited and redirects there (for example /en-IE/). Switch the market from the sidebar menu and confirm the URL and market before checking anything.',
    });
  }

  const envWord = i.phase === 'post-check' ? 'Live' : 'QA';
  const ticketUrls = i.ticketUrls ?? [];
  const shown = ticketUrls.slice(0, 3).join(', ') + (ticketUrls.length > 3 ? ` (+${ticketUrls.length - 3} more)` : '');
  if (i.envUrl) {
    items.push({ label: `${envWord} URL available`, level: 'ok', detail: i.envUrl });
  } else if (ticketUrls.length > 0) {
    // No configured site for this brand/GEO, but the ticket itself gives sample links.
    items.push({ label: `${envWord} URL available`, level: 'warn', detail: `No ${envWord.toLowerCase()} URL is configured for this brand/GEO; the link(s) written on the ticket can be used instead: ${shown}` });
  } else {
    items.push({ label: `${envWord} URL available`, level: 'fail', detail: `No ${envWord.toLowerCase()} URL is configured for this brand/GEO, and the ticket gives no link.` });
  }

  const hasRef = i.attachmentCount > 0 || HAS_LINK.test(desc) || ticketUrls.length > 0;
  items.push(hasRef
    ? { label: 'Reference available', level: 'ok', detail: ticketUrls.length > 0 ? `Link(s) on the ticket: ${shown}` : `${i.attachmentCount} attachment(s) on the ticket.` }
    : { label: 'Reference available', level: 'warn', detail: 'No attachment or link found — confirm the ticket needs no design, asset or document.' });

  const expectedStatus = i.phase === 'post-check' ? 'Production QA / Approved' : 'Ready For QA';
  items.push({ label: 'Status matches the check', level: 'ok', detail: `"${i.status}" — ${expectedStatus} expected for a ${i.phase}.` });

  return items;
}

// ── Post-check status moves ──────────────────────────────────────────────────

// Jira transition ids, read live from all 13 QA projects on 2026-12-07 (one
// shared workflow). Each id only exists from the status named beside it, so the
// right one is picked from the ticket's status, never one fixed id for all.
export const POST_CHECK_TRANSITION_IDS = {
  approvedToPostReleaseQa: process.env.JIRA_TRANSITION_POST_RELEASE_QA ?? '181',     // Approved → Post Release QA
  postReleaseQaToClosed: process.env.JIRA_TRANSITION_POST_RELEASE_CLOSED ?? '191',   // Post Release QA → Closed
  approvedToClosed: process.env.JIRA_TRANSITION_RELEASED ?? '111',                   // Approved → Closed (Released on production)
  productionQaToClosed: process.env.JIRA_TRANSITION_PRODUCTION_QA_CLOSE ?? '121',    // Production QA → Closed ("Approved by QA")
};

export interface PostCheckTransitionPlan {
  start: string | null;   // moved at the start of the pass; null when the ticket has no such move
  close: string;          // moved at the end, pass or fail
  startLabel?: string;
}

// The standard (QA PIC, 2026-12-07): a post-check starts on Approved or
// Production QA. On Approved the ticket is moved to Post Release QA while the
// check is done, like Ready For QA → In Review for a pre-check. When the check
// is done the ticket goes to Closed, whether it passed or failed. Production QA
// has no Post Release QA move, so it is only closed. null = any other status:
// the caller stops and asks instead of guessing a transition.
export function postCheckTransitionPlan(status: string, startFailed = false): PostCheckTransitionPlan | null {
  const t = POST_CHECK_TRANSITION_IDS;
  switch (status.trim().toLowerCase()) {
    case 'approved':
      return startFailed
        ? { start: null, close: t.approvedToClosed }
        : { start: t.approvedToPostReleaseQa, startLabel: 'Post Release QA', close: t.postReleaseQaToClosed };
    case 'post release qa':
      return { start: null, close: t.postReleaseQaToClosed };
    case 'production qa':
      return { start: null, close: t.productionQaToClosed };
    default:
      return null;
  }
}

// ── VPN / GEO check ──────────────────────────────────────────────────────────

// Where the machine's traffic appears to come from (ipinfo.io, the same service the
// team already uses to confirm a VPN by hand).
export interface IpLocation { country: string; region: string; city: string }

export interface VpnVerdict {
  status: 'confirmed' | 'needs-confirmation' | 'mismatch';
  message: string;
  expected: string;   // plain place name, or '' when the GEO has no single country
  detected: string;   // plain place name, or '' when the lookup failed
}

// GEO codes that are not their own country code, or that name a region of one.
const GEO_COUNTRY: Record<string, { country: string; region?: string }> = {
  UK: { country: 'GB' }, GB: { country: 'GB' },
  AB: { country: 'CA', region: 'Alberta' },
  ON: { country: 'CA', region: 'Ontario' },
};
// Codes that are brand sites or groupings, not one country.
const NO_SINGLE_COUNTRY = new Set(['COM', 'ROW', 'EU', 'INT', 'ALL', 'GLOBAL']);

function placeName(country: string): string {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(country) ?? country; } catch { return country; }
}
const describePlace = (l: IpLocation): string =>
  [l.city, l.region, placeName(l.country)].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');

// Compares the GEO on the ticket with where the traffic appears to come from. It can
// only say "looks right" or "looks wrong"; where it cannot tell (the lookup failed,
// the GEO has no single country, or the country is right but the region is not)
// the person is asked to confirm by hand.
export function vpnVerdict(geo: string, found: IpLocation | null): VpnVerdict {
  const g = String(geo ?? '').trim().toUpperCase();
  const expectedRule = !g || NO_SINGLE_COUNTRY.has(g) ? null : GEO_COUNTRY[g] ?? (/^[A-Z]{2}$/.test(g) ? { country: g } : null);
  const expected = expectedRule ? (expectedRule.region ? `${expectedRule.region}, ${placeName(expectedRule.country)}` : placeName(expectedRule.country)) : '';
  const detected = found ? describePlace(found) : '';
  if (!found || !found.country) {
    return { status: 'needs-confirmation', expected, detected: '', message: 'Could not look up where your connection appears to be. Confirm the VPN by hand.' };
  }
  if (!expectedRule) {
    return { status: 'needs-confirmation', expected: '', detected, message: `${g || 'This GEO'} is not a single country, so it cannot be checked automatically. Your connection appears to be in ${detected}. Confirm it is the right one.` };
  }
  if (found.country.toUpperCase() !== expectedRule.country) {
    return { status: 'mismatch', expected, detected, message: `Your connection appears to be in ${detected}, but ${g} needs ${expected}. Switch the VPN, then check again.` };
  }
  if (expectedRule.region && !found.region.toLowerCase().includes(expectedRule.region.toLowerCase())) {
    return { status: 'needs-confirmation', expected, detected, message: `The country matches, but your connection appears to be in ${detected} and ${g} is ${expected}. Confirm this is acceptable or switch the VPN.` };
  }
  return { status: 'confirmed', expected, detected, message: `Your connection appears to be in ${detected}, which matches ${g}.` };
}

// ── Starting the QA: the readiness gate and the move that follows it ─────────

// QA Test Intake Workflow §4.2 (draft) and the post-check standard stated by the
// QA PIC on 2026-12-07. Once the QA PIC has confirmed the VPN/GEO, the viewport
// and the assets, the ticket's status decides what happens as the pass starts:
//   pre-check / re-test:  Ready For QA -> In Review, automatically (no extra prompt).
//   post-check:           Approved -> Post Release QA. Production QA (a post-check
//                         or a live re-test) has no move at the start.
//   already moved:        In Review / Post Release QA is a resumed pass: no move.
//   any other status:     nothing is moved; the QA PIC is told the status and asked.
export type StartQaPlan =
  | { action: 'move'; transitionId: string; from: string; to: string; message: string }
  | { action: 'none'; message: string }
  | { action: 'ask'; message: string };

export function startQaPlan(status: string, phase: 'pre-check' | 'post-check'): StartQaPlan {
  const s = status.trim().toLowerCase();
  if (phase === 'pre-check') {
    if (s === 'ready for qa') {
      return { action: 'move', transitionId: process.env.JIRA_TRANSITION_IN_REVIEW ?? '71', from: 'Ready For QA', to: 'In Review', message: 'The ticket will be moved from Ready For QA to In Review as the pre-check starts.' };
    }
    if (s === 'in review') return { action: 'none', message: 'The ticket is already In Review (a resumed pass) — it will not be moved.' };
    return { action: 'ask', message: `The ticket is in "${status}", not Ready For QA. Nothing will be moved — check the status and ask the QA PIC how to proceed.` };
  }
  if (s === 'approved') {
    return { action: 'move', transitionId: POST_CHECK_TRANSITION_IDS.approvedToPostReleaseQa, from: 'Approved', to: 'Post Release QA', message: 'The ticket will be moved from Approved to Post Release QA as the post-check starts.' };
  }
  if (s === 'post release qa') return { action: 'none', message: 'The ticket is already in Post Release QA (a resumed pass) — it will not be moved.' };
  if (s === 'production qa') return { action: 'none', message: 'The ticket is in Production QA — there is no move at the start; it is closed when the post-check is done.' };
  return { action: 'ask', message: `The ticket is in "${status}". A post-check starts on Approved or Production QA. Nothing will be moved — check the status and ask the QA PIC how to proceed.` };
}

// ── Looking a status move up before sending it ───────────────────────────────

// What each default id is called in Jira's workflow (read live 2026-12-07). Before
// a move is sent, the ticket's own list of moves is read and the move is found by
// this name, so a workflow change can't send the wrong move. An id set through an
// environment variable that isn't listed here is sent as given.
export const TRANSITION_NAMES: Record<string, string> = {
  '71': 'Start QA',
  '101': 'Approved by QA',
  '81': 'QA Rejected',
  '11': 'On Hold',
  '181': 'Post Release QA',
  '191': 'Closed',
  '111': 'Released on production',
  '121': 'Approved by QA',
};

// The id to send for `wantedId` given the moves Jira offers this ticket now.
// The wanted id is used only when it still carries the expected name; if the id
// moved, the single move with the expected name is used; otherwise nothing is
// sent and the error says what Jira does offer.
export function resolveTransition(
  available: Array<{ id: string; name: string }>,
  wantedId: string,
): { id: string } | { error: string } {
  const name = TRANSITION_NAMES[wantedId];
  if (!name) return { id: wantedId };
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const byName = available.filter(t => same(t.name, name));
  if (byName.some(t => t.id === wantedId)) return { id: wantedId };
  if (byName.length === 1) return { id: byName[0].id };
  const offered = available.length ? available.map(t => `"${t.name}"`).join(', ') : 'no moves';
  return { error: `Jira does not offer a single "${name}" move on this ticket right now (it offers ${offered}).` };
}

// ── Passed tests of the run that just finished ───────────────────────────────

// Titles of the tests that passed in the newest results.json written since
// `sinceMs` under Test Reports/<brand>/<geo>/ — for a FAIL comment's
// Documentation section, so passed tests are still recorded (Standing Rules
// #6/#12). Empty when the results file can't be found or read.
// The newest results.json written since `sinceMs` under Test Reports/<brand>/<geo>/,
// or null when there is none (or the folder can't be read).
function newestResultsFile(brand: string, geo: string, sinceMs: number): string | null {
  const base = path.join(process.cwd(), 'Test Reports', brand, geo);
  let newest: { file: string; mtime: number } | undefined;
  try {
    for (const day of fs.readdirSync(base)) {
      const dayDir = path.join(base, day);
      if (!fs.statSync(dayDir).isDirectory()) continue;
      for (const run of fs.readdirSync(dayDir)) {
        if (!run.startsWith('run-')) continue;
        const file = path.join(dayDir, run, 'test-results', 'results.json');
        if (!fs.existsSync(file)) continue;
        const mtime = fs.statSync(file).mtimeMs;
        if (mtime >= sinceMs - 2_000 && (!newest || mtime > newest.mtime)) newest = { file, mtime };
      }
    }
  } catch {
    return null;
  }
  return newest?.file ?? null;
}

// Which platforms the run really covered, from the Playwright project names in
// its results ("<geo>" is the desktop project, "<geo>-mobile" the mobile one).
// The mobile project only exists when TEST_MOBILE=true was set for the run, so
// this is what to report — never an assumption. null when the results can't be
// read, so the caller can say it does not know.
export function platformOfProject(name: string): 'desktop' | 'mobile' {
  return /-mobile$/i.test(name.trim()) ? 'mobile' : 'desktop';
}

export function platformsFromProjectNames(names: string[]): Array<'desktop' | 'mobile'> {
  const found = new Set<'desktop' | 'mobile'>(names.map(platformOfProject));
  return (['desktop', 'mobile'] as const).filter(p => found.has(p));
}

// ── One settled attempt per platform ─────────────────────────────────────────

// The config retries a failing test once, so a run holds an attempt and its
// retry for each platform. The comment should carry the settled (last) attempt of
// each test per platform, with its errors and screenshots labelled by platform —
// not the same failures four times over with no way to tell mobile from desktop.
export interface RunAttempt {
  title: string;
  project: string;
  platform: 'desktop' | 'mobile';
  retry: number;
  errors: string[];
  screenshotPaths: string[];
}

export interface RefinedRun {
  errors: string[];
  screenshots: Array<{ path: string; platform: 'Desktop' | 'Mobile' }>;
}

const platformName = (p: 'desktop' | 'mobile'): 'Desktop' | 'Mobile' => (p === 'mobile' ? 'Mobile' : 'Desktop');

// The highest retry of each test within each project; desktop before mobile.
export function finalAttempts(attempts: RunAttempt[]): RunAttempt[] {
  const best = new Map<string, RunAttempt>();
  for (const a of attempts) {
    const k = a.project + '|' + a.title;
    const cur = best.get(k);
    if (!cur || a.retry > cur.retry) best.set(k, a);
  }
  const all = [...best.values()];
  return [...all.filter(a => a.platform === 'desktop'), ...all.filter(a => a.platform === 'mobile')];
}

// Errors: the settled attempts only, repeats within a platform dropped, and each
// line tagged "[Desktop]" / "[Mobile]" — but only when both platforms ran, so a
// desktop-only comment reads exactly as before.
export function refineAttempts(attempts: RunAttempt[]): RefinedRun {
  const finals = finalAttempts(attempts);
  const tag = new Set(finals.map(a => a.platform)).size > 1;
  const errors: string[] = [];
  const screenshots: RefinedRun['screenshots'] = [];
  for (const a of finals) {
    for (const e of a.errors) {
      const line = tag ? '[' + platformName(a.platform) + '] ' + e : e;
      if (!errors.includes(line)) errors.push(line);
    }
    for (const p of a.screenshotPaths) {
      if (!screenshots.some(s => s.path === p)) screenshots.push({ path: p, platform: platformName(a.platform) });
    }
  }
  return { errors, screenshots };
}

// Every attempt in the newest results.json written since `sinceMs`, or null when
// the results can't be read. Error text is shaped the way the test runner shapes it.
export function readRunAttempts(brand: string | undefined, geo: string | undefined, sinceMs: number): RunAttempt[] | null {
  if (!brand || !geo) return null;
  const file = newestResultsFile(brand, geo, sinceMs);
  if (!file) return null;
  try {
    const out: RunAttempt[] = [];
    const walk = (suites: any[]) => {
      for (const suite of suites || []) {
        for (const spec of suite.specs || []) {
          for (const t of spec.tests || []) {
            const project = String(t.projectName ?? '');
            for (const r of t.results || []) {
              const errors: string[] = [];
              for (const err of r.errors || []) {
                const msg = String(err.message ?? err.value ?? '').replace(/\x1B\[[0-9;]*m/g, '').replace(/\n/g, ' ').substring(0, 400);
                if (msg) errors.push(msg);
              }
              const screenshotPaths: string[] = [];
              for (const att of r.attachments || []) {
                if (String(att.contentType ?? '').startsWith('image/') && att.path && fs.existsSync(att.path)) screenshotPaths.push(att.path);
              }
              out.push({ title: String(spec.title ?? ''), project, platform: platformOfProject(project), retry: Number(r.retry ?? 0), errors, screenshotPaths });
            }
          }
        }
        walk(suite.suites);
      }
    };
    walk(JSON.parse(fs.readFileSync(file, 'utf-8')).suites);
    return out.length ? out : null;
  } catch {
    return null;
  }
}

export function platformsActuallyRun(brand: string | undefined, geo: string | undefined, sinceMs: number): Array<'desktop' | 'mobile'> | null {
  if (!brand || !geo) return null;
  const file = newestResultsFile(brand, geo, sinceMs);
  if (!file) return null;
  try {
    const names: string[] = [];
    const walk = (suites: any[]) => {
      for (const suite of suites || []) {
        for (const spec of suite.specs || []) for (const t of spec.tests || []) if (t.projectName) names.push(String(t.projectName));
        walk(suite.suites);
      }
    };
    walk(JSON.parse(fs.readFileSync(file, 'utf-8')).suites);
    return names.length ? platformsFromProjectNames(names) : null;
  } catch {
    return null;
  }
}

export function passedTestTitles(brand: string | undefined, geo: string | undefined, sinceMs: number): string[] {
  if (!brand || !geo) return [];
  try {
    const newestFile = newestResultsFile(brand, geo, sinceMs);
    if (!newestFile) return [];
    const titles: string[] = [];
    const walk = (suites: any[]) => {
      for (const suite of suites || []) {
        for (const spec of suite.specs || []) {
          const passed = (spec.tests || []).some((t: any) => (t.results || []).some((r: any) => r.status === 'passed'));
          if (passed && spec.title && !titles.includes(spec.title)) titles.push(spec.title);
        }
        walk(suite.suites);
      }
    };
    walk(JSON.parse(fs.readFileSync(newestFile, 'utf-8')).suites);
    return titles;
  } catch {
    return [];
  }
}

// The developers a new bug ticket can be assigned to, used by both the JIRA
// Checker and the Triage "Create JIRA ticket" popup so they offer the same
// people. Ophir Oren is the default (Bug Ticket Standard v6, Protocol §4.9
// step 12) and the person is always asked; the others stay as options. Looked up
// by name, never a guessed account id. Problems come back as plain flags, never thrown.
export const ASSIGNEE_NAMES = ['Ophir', 'Oleg', 'Gerline'];
export async function findDevelopers(jira: JiraClient): Promise<{ options: Array<{ accountId: string; displayName: string }>; flags: string[] }> {
  const options: Array<{ accountId: string; displayName: string }> = [];
  const flags: string[] = [];
  const nameMatches = await Promise.all(ASSIGNEE_NAMES.map(n => jira.searchUsers(n)));
  ASSIGNEE_NAMES.forEach((name, i) => {
    const hits = (nameMatches[i] ?? []).filter(u => u.displayName.toLowerCase().includes(name.toLowerCase()));
    if (hits.length === 1) options.push(hits[0]);
    else flags.push(hits.length === 0 ? `Could not find "${name}" in Jira — use the search box.` : `Found ${hits.length} people matching "${name}" — use the search box to pick the right one.`);
  });
  return { options, flags };
}

// Reads a newly created ticket back and compares its Affects Version with the
// version that was approved (by id → name). Returns a plain warning when they
// differ or can't be read; null when they match or none was chosen (a blank
// choice is already flagged in the draft).
export async function verifyAffectsVersion(jira: JiraClient, projectKey: string, ticketKey: string, wantedId: string): Promise<string | null> {
  if (!wantedId) return null;
  try {
    const [versions, actual] = await Promise.all([jira.getProjectVersions(projectKey), jira.getIssueVersions(ticketKey)]);
    const wanted = versions.find(v => v.id === wantedId)?.name;
    if (!wanted) return `${ticketKey}: the approved Affects Version could not be found in ${projectKey}, so it was not compared — check it in Jira.`;
    if (actual.affects.length === 1 && actual.affects[0] === wanted) return null;
    return `${ticketKey}: Affects Version mismatch — approved "${wanted}", Jira shows ${actual.affects.length ? actual.affects.map(a => `"${a}"`).join(', ') : 'none'}. Correct it in Jira.`;
  } catch (e) {
    return `${ticketKey}: could not read the Affects Version back to compare it (${e instanceof Error ? e.message : String(e)}) — check it in Jira.`;
  }
}
