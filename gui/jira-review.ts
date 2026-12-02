// JIRA Checker review page — the routes the page needs on top of the existing
// checker: the Ready For QA queue (read-only, only when the button is clicked),
// saved runs / recent checks, a per-run re-read of the Confluence standards,
// progress while a check runs, the person's answers added to the comment's
// Remarks, and a dry-run "post" that logs the comment instead of sending it.
//
// Nothing here writes to Jira. Posting for real still goes through the existing
// POST /jira/commit, which the page only calls when posting has been switched
// on with JIRA_REVIEW_ENABLE_POSTING=1.
import type { Express, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { JiraClient } from '../src/jira-client';
import { getConfluencePageText, getConfluencePageVersion } from '../src/confluence-client';
import { standardsDriftFlags } from './jira-ticket';
import { getCheckProgress, setReviewRemarks, getSessionPreview } from './jira-checker';
import { READY_FOR_QA_JQL, REVIEW_STANDARDS_PAGES } from './jira-review-support';
import { isValidKey, listRecent, readTicket, reviewDir, saveRun } from './jira-review-store';

export function reviewPostingEnabled(): boolean {
  return process.env.JIRA_REVIEW_ENABLE_POSTING === '1';
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function wrap(handler: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response) => {
    handler(req, res).catch(err => {
      console.error('[jira-review] Unhandled error:', err);
      if (!res.headersSent) res.status(500).json({ error: `Unexpected error: ${errText(err)}` });
    });
  };
}

export function registerJiraReviewRoutes(app: Express): void {
  // The one read-only search behind the "Load queue" button.
  app.get('/jira/review/queue', wrap(async (_req, res) => {
    let jira: JiraClient;
    try {
      jira = new JiraClient();
    } catch (e) {
      res.status(500).json({ error: errText(e) });
      return;
    }
    try {
      const tickets = await jira.searchTickets(READY_FOR_QA_JQL, 50);
      res.json({ jql: READY_FOR_QA_JQL, tickets });
    } catch (e) {
      res.status(502).json({ error: `Could not search Jira: ${errText(e)}` });
    }
  }));

  app.get('/jira/review/recent', (_req, res) => {
    res.json({ recent: listRecent(12) });
  });

  app.get('/jira/review/runs', (req, res) => {
    const key = String(req.query.key ?? '').toUpperCase();
    if (!isValidKey(key)) { res.status(400).json({ error: 'Invalid ticket key' }); return; }
    res.json({ ticket: readTicket(key) });
  });

  app.put('/jira/review/runs', (req, res) => {
    const meta = req.body?.meta ?? {};
    const run = req.body?.run;
    const key = String(meta.key ?? '').toUpperCase();
    if (!isValidKey(key) || !run || typeof run !== 'object' || typeof run.id !== 'string') {
      res.status(400).json({ error: 'A valid ticket key and a run with an id are required.' });
      return;
    }
    try {
      saveRun(
        { key, title: String(meta.title ?? ''), jiraStatus: String(meta.jiraStatus ?? ''), phase: String(meta.phase ?? '') },
        run as Record<string, unknown>,
      );
      res.json({ saved: true });
    } catch (e) {
      res.status(500).json({ error: `Could not save the run: ${errText(e)}` });
    }
  });

  // Start of every run: re-read the Confluence standards (ttl 0 = never the
  // cached copy) and report the versions this run was made against.
  app.post('/jira/review/standards', wrap(async (_req, res) => {
    const pages = await Promise.all(REVIEW_STANDARDS_PAGES.map(async p => {
      const [text, version] = await Promise.all([getConfluencePageText(p.id, 0), getConfluencePageVersion(p.id, 0)]);
      return { id: p.id, title: p.title, version: version?.number ?? null, readOk: text !== null && version !== null };
    }));
    const unreadable = pages.filter(p => !p.readOk).map(p => p.title);
    let drift: string[] = [];
    try { drift = await standardsDriftFlags(); } catch { /* drift warning is best-effort */ }
    res.json({
      pages,
      drift,
      warning: unreadable.length
        ? `Could not re-read these Confluence pages, so the last copy on hand was used: ${unreadable.join('; ')}.`
        : null,
    });
  }));

  app.get('/jira/review/progress', (req, res) => {
    const key = String(req.query.key ?? '').toUpperCase();
    res.json({ progress: getCheckProgress(key) });
  });

  // The person's answers, as plain factual Remarks lines on the pending comment.
  app.post('/jira/review/remarks', (req, res) => {
    const key = String(req.body?.key ?? '').toUpperCase();
    const notes = Array.isArray(req.body?.notes) ? req.body.notes.map(String) : [];
    if (!isValidKey(key)) { res.status(400).json({ error: 'Invalid ticket key' }); return; }
    const preview = setReviewRemarks(key, notes);
    if (preview === null) { res.status(400).json({ error: 'No pending check for this ticket — run the check first.' }); return; }
    res.json({ preview });
  });

  // Dry run: records the comment exactly as it would be posted and sends nothing.
  app.post('/jira/review/dry-run', (req, res) => {
    const key = String(req.body?.key ?? '').toUpperCase();
    if (!isValidKey(key)) { res.status(400).json({ error: 'Invalid ticket key' }); return; }
    const preview = getSessionPreview(key);
    if (preview === null) { res.status(400).json({ error: 'No pending check for this ticket — run the check first.' }); return; }
    const entry = `\n=== ${new Date().toISOString()} — DRY RUN for ${key} (nothing was sent to Jira) ===\n${preview}\n`;
    try {
      fs.mkdirSync(reviewDir(), { recursive: true });
      fs.appendFileSync(path.join(reviewDir(), 'dry-run.log'), entry);
    } catch (e) {
      res.status(500).json({ error: `Could not write the dry-run log: ${errText(e)}` });
      return;
    }
    console.log(`[jira-review] DRY RUN comment for ${key} logged to data/jira-reviews/dry-run.log (not sent).`);
    res.json({ logged: true, preview });
  });

  // Who is answering (the Jira account behind the token) — recorded next to each
  // answer. Read-only; falls back to a plain label when Jira can't be reached.
  app.get('/jira/review/config', wrap(async (_req, res) => {
    let me = '';
    try { me = (await new JiraClient().getMyself()).displayName; } catch { /* label stays blank */ }
    res.json({ jql: READY_FOR_QA_JQL, postingEnabled: reviewPostingEnabled(), me });
  }));
}
