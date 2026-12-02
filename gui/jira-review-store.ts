// Saved JIRA Checker review runs, so "Recent checks" and a ticket's history
// survive a restart. One JSON file per ticket under data/jira-reviews/ — the
// folder is gitignored because it holds ticket content.
import * as fs from 'fs';
import * as path from 'path';

const KEY_RE = /^[A-Z][A-Z0-9]+-\d+$/;
export const MAX_RUNS_PER_TICKET = 25;

export interface StoredTicket {
  key: string;
  title: string;
  jiraStatus: string;
  phase: string;
  runs: Array<Record<string, unknown>>;   // newest first
}

export function reviewDir(root = process.cwd()): string {
  return path.join(root, 'data', 'jira-reviews');
}

export function isValidKey(key: unknown): key is string {
  return typeof key === 'string' && KEY_RE.test(key);
}

function fileFor(key: string, root: string): string {
  if (!isValidKey(key)) throw new Error('Invalid ticket key');
  return path.join(reviewDir(root), `${key}.json`);
}

export function readTicket(key: string, root = process.cwd()): StoredTicket | null {
  const file = fileFor(key, root);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as StoredTicket;
  } catch {
    return null;   // a damaged file reads as "no history" rather than breaking the page
  }
}

// Insert a new run (by id) or replace the run with the same id; newest first.
export function saveRun(
  meta: { key: string; title: string; jiraStatus: string; phase: string },
  run: Record<string, unknown>,
  root = process.cwd(),
): StoredTicket {
  const file = fileFor(meta.key, root);
  const existing = readTicket(meta.key, root);
  const runs = (existing?.runs ?? []).filter(r => r.id !== run.id);
  runs.unshift(run);
  runs.sort((a, b) => String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')));
  const ticket: StoredTicket = {
    key: meta.key, title: meta.title, jiraStatus: meta.jiraStatus, phase: meta.phase,
    runs: runs.slice(0, MAX_RUNS_PER_TICKET),
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(ticket, null, 2));
  fs.renameSync(tmp, file);   // write-then-rename so a crash never leaves half a file
  return ticket;
}

export interface RecentCheck {
  key: string; title: string; jiraStatus: string; phase: string;
  lastRunAt: string; summary: string; state: string;
}

export function listRecent(limit = 12, root = process.cwd()): RecentCheck[] {
  const dir = reviewDir(root);
  if (!fs.existsSync(dir)) return [];
  const out: RecentCheck[] = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const key = name.slice(0, -5);
    if (!isValidKey(key)) continue;
    const t = readTicket(key, root);
    const run = t?.runs?.[0];
    if (!t || !run) continue;
    out.push({
      key: t.key, title: t.title, jiraStatus: t.jiraStatus, phase: t.phase,
      lastRunAt: String(run.finishedAt ?? run.startedAt ?? ''),
      summary: String(run.summary ?? ''), state: String(run.state ?? ''),
    });
  }
  out.sort((a, b) => b.lastRunAt.localeCompare(a.lastRunAt));
  return out.slice(0, limit);
}
