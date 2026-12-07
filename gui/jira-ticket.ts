// "Create JIRA ticket" popup backend — PROOF OF CONCEPT.
//
// Drafts one bug ticket per Triage finding, following the QKB Confluence
// standards (fetched live every time via confluence-client, never copied
// here): QA Reporting Protocols & Guidelines 2026 (page 281935875, §4) and
// the Bug Ticket Standard (page 291209218, ten-paragraph Description).
//
// The only Jira write in this module is /jira-create with confirm:true, which
// creates one new Bug and attaches the finding's screenshots to it. Jira writes
// need explicit per-action approval (Bug Ticket Standard, "Non-negotiable
// cross-cutting rules"), so that route refuses unless the person has just
// approved THIS ticket in the popup's confirm step (destination, assignee and
// attachment count shown). Everything else here is a read-only lookup, and
// /jira-create with dryRun:true still only returns the payload it would send.
import type { Express } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import Anthropic from '@anthropic-ai/sdk';
import { BRAND_URLS } from '../helpers/brand-urls';
import { JiraClient } from '../src/jira-client';
import { getConfluencePageText, getConfluencePageVersion } from '../src/confluence-client';
import { MODEL } from './visual-compare';
import { verifyAffectsVersion } from './jira-checker-support';
import { adviceProblems } from './finding-wording';

// Who a new ticket can be assigned to, looked up in Jira by name (never a
// guessed account id). Rosters per the Confluence "Team & Resource Directory"
// (Projects and QA / Product and R&D) and the people on recent Jira bugs: the QA
// team and the three developers. The person running the GUI (the Jira token's
// owner) is listed first; Ophir Oren is the default developer (Bug Ticket
// Standard v6, Protocol §4.9 step 12, changed 2026-12-01 from Boaz). The owner is
// only the fallback when Ophir can't be found in Jira.
// The confirm step names the assignee before anything is created, so the person
// is always asked.
const ASSIGNEE_LOOKUP: Array<{ name: string; role: 'QA' | 'Dev' }> = [
  { name: 'Reeve', role: 'QA' },
  { name: 'Edward', role: 'QA' },
  { name: 'Kristel', role: 'QA' },
  { name: 'Reyn', role: 'QA' },
  { name: 'Ophir', role: 'Dev' },
  { name: 'Oleg', role: 'Dev' },
  { name: 'Gerline', role: 'Dev' },
];

const PROTOCOL_PAGE_ID = '281935875';      // QA Reporting Protocols & Guidelines 2026
const BUG_STANDARD_PAGE_ID = '291209218';  // Bug Ticket Standard

// GUI brand code -> Jira project key. Only the 12 consumer-brand spaces —
// never CMS/FF/DEV/KDP/PRM/RR etc. Keys verified live against the Jira
// project list 2026-10-06; two differ from the brand code (LP1, ICE36).
// GSP (GC Safer Play) is a separate project and deliberately NOT GC's.
export const BRAND_TO_JIRA_PROJECT: Record<string, { key: string; name: string }> = {
  GC:  { key: 'GC',    name: 'GentingCasino' },
  MC:  { key: 'MC',    name: 'MegaCasino' },
  SC:  { key: 'SC',    name: 'Slingo' },
  SNG: { key: 'SNG',   name: 'SpinGenie' },
  LMS: { key: 'LMS',   name: 'LuckyMeSlots' },
  PC:  { key: 'PC',    name: 'PrimeCasino' },
  PSC: { key: 'PSC',   name: 'PrimeScratchCards' },
  PSL: { key: 'PSL',   name: 'PrimeSlots' },
  SG:  { key: 'SG',    name: 'SimbaGames' },
  ZI:  { key: 'ZI',    name: 'ZingoBingo' },
  LP:  { key: 'LP1',   name: 'lord-ping' },
  I36: { key: 'ICE36', name: 'Ice36' },
};

export type FindingEvidence = {
  platform: 'Desktop' | 'Mobile';
  screenshot: string | null;
  errorContext: string | null;
  // Where the failing attempt's recorded browser activity lives, the run folder
  // it came from, and which step of the test stopped — used to gather plain
  // facts about the failure (see failure-facts.ts). Server-side only.
  tracePath?: string | null;
  resultsDir?: string | null;
  failedStep?: string | null;
};
export type Finding = {
  id: string;
  geo: string;
  title: string;
  specFile: string;
  platforms: Array<'Desktop' | 'Mobile'>;
  // 'noticed' = the test passed but saw something wrong on the page (e.g. a raw
  // content key); built by groupObservations in server.ts, never a failure.
  status: 'failed' | 'flaky' | 'noticed';
  errorMessage: string | null;
  errorLocation: string | null;
  evidence: FindingEvidence[];
  noticedDuring?: string;
};

type Deps = {
  isValidBrand: (brand: string) => boolean;
  isValidDateStr: (dateStr: string) => boolean;
  // pinSource: the request body/query, which carries the run on screen
  // (excelReportFile + reportFolders) so the finding comes from that run.
  findFinding: (brand: string, dateStr: string, geo: string, title: string, pinSource?: unknown) => Promise<Finding | null>;
  // Plain-sentence facts about a failing check (network errors, earlier results,
  // a live re-check). Optional: the draft still works without them.
  gatherFacts?: (brand: string, dateStr: string, finding: Finding) => Promise<string[]>;
  // The Jira ticket already recorded for a finding (null if none) and the write
  // that records a new one — owned by the Triage store in server.ts.
  getSavedTicket: (brand: string, dateStr: string, finding: Finding) => { key: string; url: string } | null;
  recordTicket: (brand: string, dateStr: string, finding: Finding, ticket: { key: string; url: string }) => void;
};

const SECTION_KEYS = [
  'summaryOfBug', 'affectedGeo', 'affectedPlatform', 'affectedPages', 'environment',
  'stepsToReplicate', 'actualResult', 'expectedResult', 'impactNotes', 'ccQaTeam',
] as const;
type SectionKey = typeof SECTION_KEYS[number];

// The Description, in the Bug Ticket Standard's fixed order. Labels are the
// standard's own wording.
const SECTION_LABELS: Record<SectionKey, string> = {
  summaryOfBug: 'Summary of Bug',
  affectedGeo: 'Affected GEO',
  affectedPlatform: 'Affected Platform',
  affectedPages: 'Affected Pages',
  environment: 'Environment',
  stepsToReplicate: 'Steps to Replicate',
  actualResult: 'Actual Result',
  expectedResult: 'Expected Result',
  impactNotes: 'Impact/Notes',
  ccQaTeam: 'CC',
};

const testsRoot = (): string => path.join(process.cwd(), 'tests');
const reportsRoot = (): string => path.join(process.cwd(), 'Test Reports');

function isInside(parent: string, child: string): boolean {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function readTextSafe(file: string | null, maxChars: number): string {
  if (!file) return '';
  try {
    const resolved = path.resolve(file);
    if (!isInside(reportsRoot(), resolved)) return '';
    return fs.readFileSync(resolved, 'utf8').slice(0, maxChars);
  } catch {
    return '';
  }
}

// The test's own source — its steps and assertions are the best available
// description of what "expected" means and how to reproduce it.
function readTestSnippet(specFile: string, testTitle: string): string {
  try {
    const file = path.resolve(testsRoot(), specFile);
    if (!isInside(testsRoot(), file)) return '';
    const src = fs.readFileSync(file, 'utf8');
    const at = src.indexOf(testTitle);
    const start = at >= 0 ? at : Math.max(src.indexOf(testTitle.split(':')[0]), 0);
    return src.slice(start, start + 4500);
  } catch {
    return '';
  }
}

const hostOf = (url: string): string => {
  try { return new URL(url).host.toLowerCase(); } catch { return ''; }
};

// QA vs Live is read from the evidence itself (the page snapshot's own URLs)
// against the brand's known QA/live hosts — not assumed, because pre-live
// markets (e.g. SNG/MC AB) run against QA and the Protocol treats the two
// differently (§4.8).
function resolveEnvironment(brand: string, geo: string, pageSnapshot: string): { env: 'QA' | 'Live' | 'Unknown'; baseUrl: string | null } {
  const entry = BRAND_URLS.find(e => e.brand === brand && e.geo === geo);
  if (!entry) return { env: 'Unknown', baseUrl: null };
  const snapshot = pageSnapshot.toLowerCase();
  const qaHost = hostOf(entry.qaUrl ?? '');
  const liveHost = hostOf(entry.liveUrl ?? '');
  if (qaHost && snapshot.includes(qaHost) && qaHost !== liveHost) return { env: 'QA', baseUrl: entry.qaUrl };
  if (liveHost && snapshot.includes(liveHost)) return { env: 'Live', baseUrl: entry.liveUrl };
  return { env: 'Unknown', baseUrl: null };
}

// Same detection the ticket draft uses, for the Triage table's QA/Live tag
// and Review's wording — one rule, so the tag and the ticket can't disagree.
export function findingEnvironment(brand: string, f: Finding): 'QA' | 'Live' | 'Unknown' {
  const snapshot = f.evidence.map(e => readTextSafe(e.errorContext, 3500)).find(Boolean) ?? '';
  return resolveEnvironment(brand, f.geo, snapshot).env;
}

// The start of the page snapshot Playwright saved at the moment of failure —
// what the test actually landed on, which the error message alone never says.
export function pageSnapshotExcerpt(f: Finding, maxChars: number): string {
  const text = f.evidence.map(e => readTextSafe(e.errorContext, 12000)).find(Boolean) ?? '';
  const open = text.indexOf('```yaml');
  if (open < 0) return '';
  const body = text.slice(open + 7);
  const close = body.indexOf('```');
  return (close >= 0 ? body.slice(0, close) : body).trim().slice(0, maxChars);
}

export type BlockedPage = { kind: 'access_login' | 'bot_check' | 'block_page'; plainSummary: string; reasoning: string };

// A test that never reached the real page — it landed on a login wall or bot
// check in front of it — is neither a site bug nor a script bug. Recognised
// from the failure-time page snapshot, so the Triage row can say what the page
// IS instead of describing what is on it (e.g. a "Log in to ... Stage" form).
// Known gates only; anything else is left to the AI, which sees the same snapshot.
const BLOCKED_NOTE = 'Nothing on the real page was tested. Get the test computer through the gate (or sign in) and re-run before treating this as a bug.';
export function detectBlockedPage(f: Finding): BlockedPage | null {
  const snap = pageSnapshotExcerpt(f, 4000);
  if (!snap) return null;
  if (/Attention Required!? \| Cloudflare|Sorry, you have been blocked|you have been blocked/i.test(snap)) {
    return { kind: 'block_page', plainSummary: 'Cloudflare is blocking the test computer, so the test never reached the site.', reasoning: BLOCKED_NOTE };
  }
  if (/Just a moment|Performing security verification|Verify you are human|Checking (if the site connection is secure|your browser)|Enable JavaScript and cookies to continue/i.test(snap)) {
    return { kind: 'bot_check', plainSummary: 'Cloudflare\'s bot check stopped the test before the page loaded.', reasoning: BLOCKED_NOTE };
  }
  // A "Log in to <app>" page with an email box and a send-code button: the
  // sign-in step of Cloudflare Access (confirmed on the MC AB QA site, 2026-10-09).
  if (/heading "Log in to [^"]+"/i.test(snap) && /button "Send (me a |login )?(login )?code"/i.test(snap)) {
    return { kind: 'access_login', plainSummary: 'The site is behind a Cloudflare Access sign-in (it asks for an email and a login code), so the test could not get in.', reasoning: BLOCKED_NOTE };
  }
  return null;
}

function extractJson(raw: string): any {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  return JSON.parse(start !== -1 && end > start ? raw.slice(start, end + 1) : raw);
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

// Protocol §4.3-4.7 only (summary format, required info, expected/actual,
// evidence, multi-scope) — the rest of that page is about other workflows.
// Returns null when the section can't be found — the caller must flag that,
// never fall back to some other part of the page (an earlier version did, and
// silently sent the AI the Requirement Review chapter instead of §4).
function protocolIssueSection(text: string): string | null {
  const from = text.search(/(^|\n)4\.3 /);
  if (from < 0) return null;
  const rest = text.slice(from);
  const to = rest.slice(1).search(/\n4\.8 /);
  return (to >= 0 ? rest.slice(0, to + 1) : rest.slice(0, 12000)).trim();
}

// These two pages are long; the client's default 8,000-char cut-off dropped
// most of the Protocol (everything from §3.2 on, i.e. all of §4).
const STANDARDS_MAX_CHARS = 60000;

// ── Change warning ───────────────────────────────────────────────────────
// The AI draft reads the standards live, but the CHECKS in this file (title
// format, section order and labels, Fix Version "Next", steps opening with a
// URL, COM-vs-UK, no trailing status tag) were written by hand from these
// pages as they stood on the date below. If a page has been edited since,
// those checks may no longer match it — so the popup warns instead of
// letting the code drift silently.
//
// WHEN YOU UPDATE THE CHECKS: re-read the page, change the code to match,
// THEN bump the version number here (and the date). Never bump it without
// re-reading — that would just silence the warning.
//
// Settled by the QA PIC (Bug Ticket Standard v6, Protocol §4.9 step 12, the
// 2026-12-01 pack): Ophir Oren by default, and the person is always asked. This
// replaced Boaz (v5) and, before that, "created under the person running the
// GUI" (2026-10-08). Also in v6: the draft states the footer version and the
// Affects Version it maps to, and after creation the ticket is read back and the
// Affects Version compared again (see verifyAffectsVersion).
// Actual-vs-Expected order: Actual first, then Expected (confirmed by the QA
// PIC 2026-12-05, matching the Bug Ticket Standard). The Confluence pages still
// list it as open (the Protocol contradicts itself), so re-check when they change.
// Expected normally comes from the ticket, or from the live site when the bug is
// found on QA and not on live.
export const CHECKS_WRITTEN_AGAINST = {
  asOf: '2026-12-07',
  pages: [
    { id: BUG_STANDARD_PAGE_ID, title: 'Bug Ticket Standard', version: 6 },
    { id: PROTOCOL_PAGE_ID, title: 'QA Reporting Protocols & Guidelines 2026', version: 7 },
    { id: '281870363', title: 'Kinetic Digital — Brands & GEO Mapping', version: 3 }, // basis of the COM-vs-UK rule
    { id: '282001429', title: 'QA Lessons — Standing Rules', version: 16 }, // basis of the no-advice (#28) and unrecorded-market (#31) checks
    { id: '281739267', title: 'QA Role & Working Conventions', version: 7 }, // basis of the Ophir-default assignee and the both-platform rule
    { id: '298385411', title: 'QA Test Intake Workflow (draft)', version: 13 }, // basis of the readiness checks and post-check status moves
  ],
};

// One plain-language warning per page that has changed since the checks were
// written. Silent when nothing changed, or when a version can't be read (the
// text fetch has its own warning for an unreachable Confluence).
export async function standardsDriftFlags(baseline = CHECKS_WRITTEN_AGAINST): Promise<string[]> {
  const current = await Promise.all(baseline.pages.map(p => getConfluencePageVersion(p.id)));
  const flags: string[] = [];
  baseline.pages.forEach((p, i) => {
    const now = current[i];
    if (!now || now.number === p.version) return;
    const when = now.when ? new Date(now.when).toISOString().slice(0, 10) : 'recently';
    flags.push(
      `"${p.title}" has been edited${now.by ? ` by ${now.by}` : ''} on ${when} (version ${p.version} → ${now.number}) since this popup's checks were written on ${baseline.asOf}. ` +
      'The draft below follows the new text, but the checks that run when you press Create may be out of date — read the page and tell whoever maintains this popup before relying on them.',
    );
  });
  return flags;
}

function adfText(text: string, bold = false): any {
  return bold ? { type: 'text', text, marks: [{ type: 'strong' }] } : { type: 'text', text };
}
const adfPara = (...content: any[]): any => ({ type: 'paragraph', content });

// ADF for the Description: one bold label paragraph then its content, each as
// its own block. Steps are a real numbered list followed by an empty
// paragraph — ADF has no "list absorbs the next line" trap (that is a
// ProseMirror editor behaviour, not an API one).
function buildDescriptionAdf(sections: Record<SectionKey, string>): any {
  const content: any[] = [];
  for (const key of SECTION_KEYS) {
    const value = sections[key] ?? '';
    content.push(adfPara(adfText(`${SECTION_LABELS[key]}${key === 'ccQaTeam' ? ':' : ''}`, true), ...(key === 'ccQaTeam' ? [adfText(` ${value}`)] : [])));
    if (key === 'ccQaTeam') continue;
    if (key === 'stepsToReplicate') {
      const steps = value.split('\n').map(s => s.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
      content.push({
        type: 'orderedList',
        content: steps.map(s => ({ type: 'listItem', content: [adfPara(adfText(s))] })),
      });
      content.push(adfPara());
    } else {
      for (const line of value.split('\n').filter(l => l.trim())) content.push(adfPara(adfText(line)));
    }
  }
  return { type: 'doc', version: 1, content };
}

export function registerJiraTicketRoutes(app: Express, deps: Deps): void {
  // Evidence screenshot for the popup thumbnail, resolved by finding + platform
  // (never a client-supplied path) and confined to Test Reports/.
  app.get('/triage-evidence', async (req, res) => {
    const brand = String(req.query.brand ?? '');
    const dateStr = String(req.query.dateStr ?? '');
    const platform = String(req.query.platform ?? '');
    if (!deps.isValidBrand(brand) || !deps.isValidDateStr(dateStr)) { res.status(400).end(); return; }
    const finding = await deps.findFinding(brand, dateStr, String(req.query.geo ?? ''), String(req.query.title ?? ''), req.query);
    const shot = finding?.evidence.find(e => e.platform === platform)?.screenshot;
    if (!shot) { res.status(404).end(); return; }
    const resolved = path.resolve(shot);
    if (!isInside(reportsRoot(), resolved) || !fs.existsSync(resolved)) { res.status(404).end(); return; }
    res.sendFile(resolved);
  });

  app.post('/jira-draft', async (req, res) => {
    const brand = String(req.body?.brand ?? '');
    const dateStr = String(req.body?.dateStr ?? '');
    const geo = String(req.body?.geo ?? '');
    const title = String(req.body?.title ?? '');
    if (!deps.isValidBrand(brand) || !deps.isValidDateStr(dateStr)) {
      res.status(400).json({ error: 'Invalid brand or date.' });
      return;
    }
    const project = BRAND_TO_JIRA_PROJECT[brand];
    if (!project) {
      res.status(400).json({ error: `No Jira space is mapped for brand ${brand}.` });
      return;
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set — add it to .env to draft tickets.' });
      return;
    }
    const finding = await deps.findFinding(brand, dateStr, geo, title, req.body);
    if (!finding) {
      res.status(404).json({ error: 'That finding is not part of this run.' });
      return;
    }

    const flags: string[] = [];

    // What the Triage row already told the QA person (the AI's one-line summary,
    // or the plain restatement before Review). The ticket must carry it over, not
    // replace it with a different account of the same failure.
    const whatHappened = str(req.body?.whatHappened).slice(0, 600);
    // The test never reached the real page (login wall / bot check), so a
    // "missing element" is not a product defect. Detected from the evidence.
    const gate = detectBlockedPage(finding);

    // ── Live standards + read-only Jira lookups, in parallel ──────────────
    const [protocolText, bugStandardText, jiraLookups, driftFlags] = await Promise.all([
      getConfluencePageText(PROTOCOL_PAGE_ID, undefined, STANDARDS_MAX_CHARS),
      getConfluencePageText(BUG_STANDARD_PAGE_ID, undefined, STANDARDS_MAX_CHARS),
      (async () => {
        try {
          const jira = new JiraClient();
          const [me, nameMatches, versions, fields] = await Promise.all([
            jira.getMyself(),
            Promise.all(ASSIGNEE_LOOKUP.map(a => jira.searchUsers(a.name))),
            jira.getProjectVersions(project.key),
            jira.getIssueTypeFields(project.key, 'Bug'),
          ]);
          return { me, nameMatches, versions, fields, error: null as string | null };
        } catch (e) {
          return { me: null, nameMatches: [] as Array<Array<{ accountId: string; displayName: string }>>, versions: [], fields: null, error: e instanceof Error ? e.message : String(e) };
        }
      })(),
      standardsDriftFlags(),
    ]);
    // First in the list: it affects how far to trust everything else below.
    flags.unshift(...driftFlags);
    if (!bugStandardText) flags.push('Could not read the Bug Ticket Standard from Confluence — the draft was written without it. Check it against the standard before creating.');
    const protocolIssues = protocolText ? protocolIssueSection(protocolText) : null;
    if (!protocolIssues) flags.push('Could not read the issue-reporting section (§4) of QA Reporting Protocols & Guidelines from Confluence — the draft was written without it.');
    // Assignee choices: me first (the default), then each named person — but only
    // when the name matches exactly one Jira account; an ambiguous or missing name
    // is flagged, never guessed.
    const assigneeOptions: Array<{ accountId: string; displayName: string; role?: 'QA' | 'Dev' }> = [];
    const addAssignee = (u: { accountId: string; displayName: string }, role?: 'QA' | 'Dev') => {
      if (!assigneeOptions.some(o => o.accountId === u.accountId)) assigneeOptions.push({ ...u, role });
    };
    ASSIGNEE_LOOKUP.forEach(({ name, role }, i) => {
      const hits = (jiraLookups.nameMatches[i] ?? []).filter(u => u.displayName.toLowerCase().includes(name.toLowerCase()));
      if (hits.length === 1) addAssignee(hits[0], role);
      else if (!jiraLookups.error) flags.push(hits.length === 0 ? `Could not find "${name}" in Jira for the assignee list.` : `Found ${hits.length} people matching "${name}" in Jira — use the search box to pick the right one.`);
    });
    // The token's owner is the default; make sure it is first even if not matched above.
    if (jiraLookups.me) {
      const at = assigneeOptions.findIndex(o => o.accountId === jiraLookups.me!.accountId);
      const mine = at >= 0 ? assigneeOptions.splice(at, 1)[0] : { ...jiraLookups.me, role: 'QA' as const };
      assigneeOptions.unshift(mine);
    }
    // Ophir Oren by default; the token's owner only if Ophir isn't a single Jira match.
    const defaultAssignee = assigneeOptions.find(o => o.role === 'Dev' && /ophir/i.test(o.displayName)) ?? jiraLookups.me;
    if (jiraLookups.error) flags.push(`Could not read Jira (${jiraLookups.error}) — project, priority, versions and assignee below are unconfirmed.`);
    else if (!jiraLookups.fields) flags.push(`Jira space ${project.key} has no "Bug" work type.`);

    // ── Evidence the AI is allowed to reason from ────────────────────────
    const errorContext = finding.evidence.map(e => readTextSafe(e.errorContext, 3500)).find(Boolean) ?? '';
    const testSnippet = finding.status === 'noticed' ? '' : readTestSnippet(finding.specFile, finding.title);
    const { env, baseUrl } = resolveEnvironment(brand, geo, errorContext);
    if (env === 'Unknown') flags.push('Could not tell from the evidence whether this was the QA or the live site — set Environment yourself.');

    const evidence = finding.evidence
      .filter(e => e.screenshot)
      .map(e => ({
        platform: e.platform,
        url: `/triage-evidence?${new URLSearchParams({ brand, dateStr, geo, title, platform: e.platform }).toString()}`,
      }));
    if (evidence.length === 0) flags.push('No screenshot was captured for this failure — attach evidence by hand (Protocol §4.6: state why if none).');

    const platformText = finding.platforms.join(', ');
    // Facts read from the run's own recorded activity and a read-only re-check.
    // A "noticed" item is not a failed check, so it has none.
    // Lines about the test script itself are for the QA person reading Triage,
    // not for the ticket (a ticket never mentions how the automation works).
    const factLines = (finding.status === 'noticed' || !deps.gatherFacts ? [] : await deps.gatherFacts(brand, dateStr, finding).catch(() => [] as string[]))
      .filter(l => !/test script/i.test(l) && !/^The check stopped at the step/i.test(l));
    // A "noticed" item is not a failed test: the functional check passed, but the
    // page showed text that was never filled in (e.g. a raw content key). The
    // draft is about that text, not about any test or any broken flow.
    const noticed = finding.status === 'noticed';
    const noticedRules = noticed ? `
- THIS IS NOT A TEST FAILURE. The automated check passed and the flow works. The ticket is about ONE thing only: the page shows wording that was never filled in (a content key / placeholder). Do not say anything is broken, blocked or missing beyond that.
- "issue" names it, for example 'Placeholder text "<the exact text>" shown at the top of the registration form'. Quote the exact text from the evidence, character for character.
- stepsToReplicate: only the steps needed to open the place where it appears (for example opening the registration form), as seen in the evidence and the test's own steps.
- actualResult: the exact text the visitor sees and where. expectedResult: the real wording for that spot (or nothing if it is not meant to show) — the real wording is not known to QA, so say so in needsHumanCheck and name the content owner as the person to confirm it.` : '';
    const prompt = `You are drafting ONE Jira bug ticket for a QA engineer, from ${noticed ? 'something an automated regression test noticed on the page (the test itself passed)' : 'an automated regression test failure'}. Follow the team's official standards below exactly.

=== BUG TICKET STANDARD (Confluence, live) ===
${bugStandardText ?? '(unavailable)'}

=== QA REPORTING PROTOCOL §4.3-4.7 (Confluence, live) ===
${protocolIssues ?? '(unavailable)'}

=== ${noticed ? 'WHAT WAS NOTICED' : 'THE FAILURE'} ===
Brand: ${brand}   GEO: ${geo}   Platform(s) ${noticed ? 'it was seen on' : 'that failed'}: ${platformText}   Environment: ${env}
Base URL for this brand/GEO/environment: ${baseUrl ?? '(unknown)'}
Test: ${finding.title}
Test file: ${finding.specFile}
Error: ${finding.errorMessage ?? '(none captured)'}
Error location: ${finding.errorLocation ?? '(unknown)'}

=== WHAT THE QA PERSON ALREADY SEES ON THE TRIAGE SCREEN (established fact — carry it over) ===
${[gate ? `${gate.plainSummary} ${gate.reasoning}` : '', whatHappened].filter(Boolean).join(' ') || '(nothing recorded)'}

=== EVIDENCE GATHERED FROM THE RUN (established fact — use it) ===
${factLines.length ? factLines.map(l => `- ${l}`).join('\n') : '(none gathered)'}

--- The test's own code (its steps and assertions show what the page is expected to do) ---
${testSnippet || '(unavailable)'}

--- Playwright's page snapshot + error details at the moment of failure ---
${errorContext || '(unavailable)'}

Write the ticket content as ONLY a JSON object (no prose before/after):
{
  "pageFeature": "the page or feature, 1-4 words, e.g. 'Help Page'",
  "issue": "what is wrong, a short phrase for the ticket title, e.g. 'FAQ accordion is missing' — a bug description, not the test name",
  "summaryOfBug": "one or two plain sentences describing the defect",
  "affectedPages": [ { "name": "page name", "url": "full URL" } ],
  "stepsToReplicate": ["step 2", "step 3", "..."],
  "actualResult": "what currently happens, observable behaviour only, no guessed cause",
  "expectedResult": "what should happen",
  "impactNotes": "short context, or 'None'",
  "needsHumanCheck": ["anything you INFERRED rather than saw in the evidence"]
}
Rules:
- Use ONLY URLs that appear in the evidence above or are the base URL plus a path you can see in the evidence/test code. Never invent a domain.
- stepsToReplicate: do NOT include the opening URL step — it is added for you. Write the remaining steps as short imperative sentences from the test's own steps. Include only the steps needed to reach and observe the defect — no filler such as 'confirm you are logged out'.
- Describe what a USER sees, not selectors or test internals (no CSS selectors, no 'locator', no 'timeout').
- expectedResult must come from what the test asserts; if the requirement itself is not stated anywhere above, say so in needsHumanCheck.
- impactNotes is for user-facing impact and useful context only. Never mention the test code, skip guards, selectors or how the automation works.
- Do not add examples, names, numbers or wording that do not appear in the evidence above (for instance, do not list example payment providers or quote page text you were not given). If a detail would help but is not in the evidence, leave it out.
- Do not mention ISTQB or any testing-theory terminology.
- The established statement above is what the QA person has already read and agreed with. The summaryOfBug and actualResult MUST carry it over, in plain words, and must not contradict it or swap it for a different explanation of the same failure.
- If the established statement says the test was stopped by a login, sign-in, bot check or block page (it never reached the real page), the ticket is about THAT access problem, not about a "missing" button or element: "issue" names it (for example "Behind a Cloudflare Access sign-in, test cannot reach the page"), stepsToReplicate are only the steps needed to see the gate, expectedResult says the page should load for the testing computer without the gate, and needsHumanCheck says who should allow the test computer through is still to be confirmed.
- Use the evidence gathered from the run: put the exact page address and what the site answered (for example "returns HTTP 404, page not found") into actualResult, and a "Checked again just now" line as a re-check, worded as "Re-checked: still returns ...". If it says the check passed in an earlier run, say so in impactNotes with the time. Use only what those lines say.
- A page address in the evidence that the site answered with an error is the BROKEN DESTINATION, not where a visitor starts. affectedPages lists the page the visitor was on when they used the link or button (from the test's steps and the base URL), and the broken address is named separately in actualResult. Never make the broken address the page to open in the steps.
- Never write the words "true", "false", "expected" or "received" about the test's own checks. Say in everyday words what the visitor sees.
- Findings are observations, not instructions (Standing Rules #28): summaryOfBug, actualResult and impactNotes say what was seen and where it differs from what was expected. Never tell the developer what to do or how to fix it (no "resize it to…", "should be changed", "please fix", no suggestions or recommendations).
- Plain language a non-developer teammate can follow.${noticedRules}`;

    let ai: any;
    try {
      const client = new Anthropic({ apiKey });
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 1800,
        messages: [{ role: 'user', content: prompt }],
      });
      const raw = response.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('\n').trim();
      ai = extractJson(raw);
    } catch (e) {
      res.status(502).json({ error: `Could not draft the ticket: ${e instanceof Error ? e.message : String(e)}` });
      return;
    }

    // ── Deterministic parts (not left to the AI) ─────────────────────────
    const pages: Array<{ name: string; url: string }> = (Array.isArray(ai.affectedPages) ? ai.affectedPages : [])
      .map((p: any) => ({ name: str(p?.name), url: str(p?.url) }))
      .filter((p: { name: string; url: string }) => p.url);
    // A URL on a host other than this brand's QA/live host is a hallucination
    // risk — drop to the base URL rather than ship an invented link.
    const okHost = baseUrl ? hostOf(baseUrl) : '';
    const safePages = pages.filter(p => !okHost || hostOf(p.url) === okHost);
    if (pages.length !== safePages.length) flags.push('The AI proposed a page URL on an unexpected site; it was removed — check Affected Pages.');
    if (safePages.length === 0 && baseUrl) {
      safePages.push({ name: str(ai.pageFeature) || 'Page', url: baseUrl });
      flags.push('No page URL could be confirmed from the evidence; the site home URL was used — set the exact page.');
    }
    const firstStepUrl = safePages[0]?.url ?? baseUrl ?? '[URL]';
    const steps = [
      `Go to ${firstStepUrl} as a logged-out user (GEO: ${geo}, ${platformText}).`,
      ...(Array.isArray(ai.stepsToReplicate) ? ai.stepsToReplicate.map(str).filter(Boolean) : []),
    ];

    const needsHumanCheck: string[] = (Array.isArray(ai.needsHumanCheck) ? ai.needsHumanCheck : []).map(str).filter(Boolean);

    // Title: exactly three segments, "[Brand + Geo] - [Page/Feature] - [Issue]",
    // no trailing status tags (Protocol §4.3 / Bug Ticket Standard).
    const summary = `${brand} ${geo} - ${str(ai.pageFeature) || 'Page'} - ${str(ai.issue) || 'Issue found by regression test'}`;

    // Fix Version: the project's option with "Next" in its name (Protocol §4.9 step 11).
    const next = jiraLookups.versions.find(v => /next/i.test(v.name) && !v.archived) ?? null;
    if (!next && !jiraLookups.error) flags.push(`No "Next" Fix Version found in ${project.key} — set it after creating.`);

    // Priority: "Normal" per Protocol §4.9; Jira's own scheme may call it Medium.
    const priorityOptions = jiraLookups.fields?.fields?.priority?.allowedValues ?? [];
    const priority = priorityOptions.find(p => /^normal$/i.test(p)) ?? priorityOptions.find(p => /^medium$/i.test(p)) ?? priorityOptions[0] ?? null;

    // The test never reached the real page, so what the draft describes (e.g. a
    // "missing" button) is not a product defect. Said first and plainly.
    if (gate) flags.unshift(`Do not file this as a product bug. ${gate.plainSummary} ${gate.reasoning}`);
    flags.push('Affects Version and the x.xx-post label need the version shown in the site footer (e.g. "V: 2.19.0") — enter it below. The Affects Version is then matched to the project\'s real version name (e.g. "SC 2.34 Autumn 28/09", not "SC 2.34"); it is never built from the footer number.');

    res.json({
      project,
      issueType: 'Bug',
      summary,
      sections: {
        summaryOfBug: str(ai.summaryOfBug),
        affectedGeo: geo,
        affectedPlatform: platformText,
        affectedPages: safePages.map(p => `${p.name}: ${p.url}`).join('\n'),
        environment: env === 'Unknown' ? '' : env === 'QA' ? 'QA (staging)' : 'Live (production)',
        stepsToReplicate: steps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
        // For a known gate, never let the draft drop the real cause: if the AI's
        // wording doesn't mention it, the established statement leads.
        actualResult: gate && !/cloudflare|sign-?in|log\s?in code|login code|bot check|blocked/i.test(str(ai.actualResult))
          ? `${gate.plainSummary} ${str(ai.actualResult)}`.trim()
          : str(ai.actualResult),
        expectedResult: str(ai.expectedResult),
        impactNotes: str(ai.impactNotes) || 'None',
        ccQaTeam: 'QA Team',
      } satisfies Record<SectionKey, string>,
      environment: env,
      fields: {
        priority,
        priorityOptions,
        assignee: defaultAssignee,
        assigneeOptions,
        fixVersion: next ? { id: next.id, name: next.name } : null,
        versionOptions: jiraLookups.versions.filter(v => !v.archived).map(v => ({ id: v.id, name: v.name })),
        brandCode: brand,
      },
      needsHumanCheck,
      flags,
      evidence,
    });
  });

  // Other developers to assign to (the person is always asked — Protocol §4.9
  // step 12). Read-only lookup by name.
  app.get('/jira-users', async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) { res.json({ users: [] }); return; }
    try {
      res.json({ users: await new JiraClient().searchUsers(q) });
    } catch (e) {
      res.status(502).json({ error: `Could not search Jira: ${e instanceof Error ? e.message : String(e)}` });
    }
  });

  // Validates the edited draft against the written standard and builds the exact
  // Jira payload. Problems are reported, never silently fixed.
  function checkDraft(brand: string, draft: any) {
    const project = BRAND_TO_JIRA_PROJECT[brand];
    const sections = {} as Record<SectionKey, string>;
    for (const key of SECTION_KEYS) sections[key] = str(draft?.sections?.[key]);
    const summary = str(draft?.summary);

    const problems: string[] = [];
    if (!summary) problems.push('Summary is empty.');
    else if ((summary.match(/ - /g) ?? []).length < 2) problems.push('Summary should be "[Brand + Geo] - [Page/Feature] - [Issue]" (three parts).');
    if (/\b(TEST|TEST RUN)\b/i.test(summary.split(' - ').slice(3).join(' - '))) problems.push('Summary has a trailing status tag — the standard allows exactly three parts.');
    for (const key of SECTION_KEYS) if (!sections[key]) problems.push(`"${SECTION_LABELS[key]}" is empty.`);
    if (sections.stepsToReplicate && !/https?:\/\//i.test(sections.stepsToReplicate.split('\n')[0] ?? '')) problems.push('Steps to Replicate must open with a real URL.');
    if (/^com$/i.test(sections.affectedGeo.trim()) && ['GC', 'SC', 'SNG'].includes(brand)) problems.push(`${brand}'s .com site is the UK site — Affected GEO should say UK, not COM.`);
    // Standing Rules #28: findings say what was observed, never what to fix.
    // Expected Result is left alone — it states what the ticket asks for.
    problems.push(...adviceProblems({
      Summary: summary,
      [SECTION_LABELS.summaryOfBug]: sections.summaryOfBug,
      [SECTION_LABELS.actualResult]: sections.actualResult,
      [SECTION_LABELS.impactNotes]: sections.impactNotes,
    }));
    const priority = str(draft?.priority);
    const assigneeId = str(draft?.assigneeAccountId);
    if (!assigneeId) problems.push('No assignee — choose the developer to assign it to.');

    const fixVersionId = str(draft?.fixVersionId);
    const affectsVersionId = str(draft?.affectsVersionId);
    const labels: string[] = (Array.isArray(draft?.labels) ? draft.labels : []).map(str).filter(Boolean);

    const fields: Record<string, unknown> = {
      project: { key: project.key },
      issuetype: { name: 'Bug' },
      summary,
      description: buildDescriptionAdf(sections),
      assignee: { accountId: assigneeId },
      ...(priority ? { priority: { name: priority } } : {}),
      ...(labels.length ? { labels } : {}),
      ...(fixVersionId ? { fixVersions: [{ id: fixVersionId }] } : {}),
      ...(affectsVersionId ? { versions: [{ id: affectsVersionId }] } : {}),
    };
    const unset: string[] = [];
    if (!fixVersionId) unset.push('Fix Version');
    if (!affectsVersionId) unset.push('Affects Version');
    if (!labels.length) unset.push('Labels');
    return { project, problems, fields, unset };
  }

  app.post('/jira-create', async (req, res) => {
    const brand = String(req.body?.brand ?? '');
    const draft = req.body?.draft;
    if (!deps.isValidBrand(brand) || !draft || typeof draft !== 'object') {
      res.status(400).json({ error: 'Invalid request.' });
      return;
    }
    if (!BRAND_TO_JIRA_PROJECT[brand]) { res.status(400).json({ error: `No Jira space is mapped for brand ${brand}.` }); return; }
    const { project, problems, fields, unset } = checkDraft(brand, draft);

    if (req.body?.dryRun === true) {
      const attachments: string[] = (Array.isArray(draft.evidencePlatforms) ? draft.evidencePlatforms : []).map(str).filter(Boolean);
      res.json({
        dryRun: true,
        sent: false,
        note: 'DRY RUN — nothing was sent to Jira.',
        ok: problems.length === 0,
        problems,
        unsetFieldsToFlagInRemarks: unset,
        wouldPostTo: `POST ${(process.env.JIRA_BASE_URL ?? '').replace(/\/$/, '')}/rest/api/3/issue`,
        payload: { fields },
        thenAttach: attachments.map(p => `${p} screenshot (uploaded to the new ticket after it is created)`),
      });
      return;
    }

    // ── Real creation: only on an explicit, just-given approval ───────────
    if (req.body?.confirm !== true) {
      res.status(400).json({ error: 'Not approved — nothing was sent to Jira.' });
      return;
    }
    const dateStr = String(req.body?.dateStr ?? '');
    if (!deps.isValidDateStr(dateStr)) { res.status(400).json({ error: 'Invalid date.' }); return; }
    // The finding (and its screenshots) is re-derived from the run itself —
    // the client never supplies a file path or decides what already has a ticket.
    const finding = await deps.findFinding(brand, dateStr, String(req.body?.geo ?? ''), String(req.body?.title ?? ''), req.body);
    if (!finding) { res.status(404).json({ error: 'That finding is not part of this run. Nothing was sent to Jira.' }); return; }
    const existing = deps.getSavedTicket(brand, dateStr, finding);
    if (existing) { res.status(409).json({ error: `This finding already has a Jira ticket (${existing.key}). Nothing was sent to Jira.`, ticket: existing }); return; }
    if (problems.length) { res.status(422).json({ error: 'The draft does not meet the standard yet. Nothing was sent to Jira.', problems }); return; }

    let jira: JiraClient;
    let created: { key: string; url: string };
    try {
      jira = new JiraClient();
      created = await jira.createIssue(fields);
    } catch (e) {
      const detail = (e as any)?.response?.data ? JSON.stringify((e as any).response.data) : (e instanceof Error ? e.message : String(e));
      res.status(502).json({ error: `Jira did not create the ticket: ${detail}` });
      return;
    }

    // The ticket now exists — record it first so the row shows the link even if
    // an attachment fails, and a retry can never create a duplicate.
    let recordError: string | null = null;
    try { deps.recordTicket(brand, dateStr, finding, created); } catch (e) { recordError = e instanceof Error ? e.message : String(e); }

    const attached: string[] = [];
    const attachFailed: string[] = [];
    for (const ev of finding.evidence) {
      if (!ev.screenshot) continue;
      const resolved = path.resolve(ev.screenshot);
      if (!isInside(reportsRoot(), resolved) || !fs.existsSync(resolved)) { attachFailed.push(`${ev.platform} (file missing)`); continue; }
      try {
        await jira.uploadAttachment(created.key, resolved);
        attached.push(ev.platform);
      } catch (e) {
        attachFailed.push(`${ev.platform} (${e instanceof Error ? e.message : String(e)})`);
      }
    }

    // Bug Ticket Standard v6: read the ticket back and compare its Affects
    // Version with the one that was approved — a mismatch is reported, never left.
    const approvedAffectsId = ((fields as { versions?: Array<{ id: string }> }).versions ?? [])[0]?.id ?? '';
    const affectsVersionWarning = await verifyAffectsVersion(jira, project.key, created.key, approvedAffectsId);

    res.json({
      created: true,
      ticket: created,
      project: project.key,
      attached,
      attachFailed,
      unsetFieldsToFlagInRemarks: unset,
      affectsVersionWarning,
      recordError,
    });
  });
}
