import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import FormData from 'form-data';
import * as dotenv from 'dotenv';
dotenv.config();

// Staging never writes to Jira (see helpers/staging.cjs and docs/GUI-STAGING.md).
// Reads (tickets, versions, users, fields) are untouched.
const { isStaging, jiraWritesAllowedInStaging, stagingBlockMessage } = require('../helpers/staging.cjs') as {
  isStaging: () => boolean;
  jiraWritesAllowedInStaging: () => boolean;
  stagingBlockMessage: (action: string, hint?: string) => string;
};
// Why a Jira write would be refused right now (staging), or null when writes are
// allowed — lets a caller say so plainly instead of treating it as a failure.
export function jiraWriteBlockedReason(): string | null {
  return isStaging() && !jiraWritesAllowedInStaging() ? stagingBlockMessage('change a ticket status in Jira') : null;
}

function assertJiraWritable(action: string): void {
  if (isStaging() && !jiraWritesAllowedInStaging()) {
    throw new Error(stagingBlockMessage(`${action} in Jira`, 'To test a Jira write on purpose, restart staging with --allow-jira-writes and use a throwaway ticket.'));
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface JiraTicket {
  key: string;
  projectKey: string;         // Jira's own project key (e.g. "SC", "ICE36", "LP1") — authoritative, not guessed from the ticket key string
  summary: string;
  description: string;        // Plain text extracted from Atlassian Document Format
  descriptionRaw: unknown;    // Raw ADF object for advanced parsing
  status: string;
  assignee: string | null;
  reporter: string | null;
  attachments: JiraAttachment[];
  labels: string[];
  priority: string;
}

export interface JiraAttachment {
  filename: string;
  content: string;   // Download URL
  mimeType: string;
}

export interface JiraComment {
  id: string;
  authorAccountId: string | null;
  authorName: string;
  created: string;   // ISO timestamp
  bodyText: string;  // Plain text extracted from Atlassian Document Format
}

export interface JiraTransition {
  id: string;
  name: string;
}

// ─── ADF → Plain Text ─────────────────────────────────────────────────────────

export function adfToText(node: any): string {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  // A table: one line per row, cells separated, so a link in one cell is never glued to
  // the next cell's text (it used to read "…/es/casino/9hreflanges-ES").
  if (node.type === 'table') return (node.content ?? []).map(adfToText).join('\n');
  if (node.type === 'tableRow') return (node.content ?? []).map(adfToText).join(' | ');
  if (node.type === 'tableCell' || node.type === 'tableHeader') {
    return (node.content ?? []).map(adfToText).map((s: string) => s.trim()).filter(Boolean).join(' ');
  }
  if (node.type === 'doc') return (node.content ?? []).map(adfToText).join('\n');
  if (node.type === 'paragraph') return (node.content ?? []).map(adfToText).join('');
  if (node.type === 'bulletList' || node.type === 'orderedList') {
    return (node.content ?? []).map(adfToText).join('\n');
  }
  if (node.type === 'listItem') return '- ' + (node.content ?? []).map(adfToText).join('').trim();
  if (Array.isArray(node.content)) return node.content.map(adfToText).join('');
  return '';
}

// ─── Client ──────────────────────────────────────────────────────────────────

export class JiraClient {
  private http: AxiosInstance;
  private baseUrl: string;
  private email: string;
  private token: string;

  constructor() {
    const email = process.env.JIRA_EMAIL;
    const token = process.env.JIRA_API_TOKEN;
    const baseUrl = process.env.JIRA_BASE_URL;

    if (!email || !token || !baseUrl) {
      throw new Error(
        'Missing JIRA credentials. Set JIRA_EMAIL, JIRA_API_TOKEN, JIRA_BASE_URL in .env'
      );
    }

    this.email = email;
    this.token = token;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.http = axios.create({
      baseURL: `${this.baseUrl}/rest/api/3`,
      auth: { username: email, password: token },
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
    });
  }

  // ── Fetch a ticket ──────────────────────────────────────────────────────────
  async getTicket(issueKey: string): Promise<JiraTicket> {
    const res = await this.http.get(`/issue/${issueKey}`, {
      params: { fields: 'summary,description,status,assignee,reporter,attachment,labels,priority,project' },
    });
    const f = res.data.fields;

    return {
      key: issueKey,
      projectKey: f.project?.key ?? issueKey.split('-')[0],
      summary: f.summary ?? '',
      description: adfToText(f.description),
      descriptionRaw: f.description,
      status: f.status?.name ?? '',
      assignee: f.assignee?.accountId ?? null,
      reporter: f.reporter?.accountId ?? null,
      attachments: (f.attachment ?? []).map((a: any) => ({
        filename: a.filename,
        content: a.content,
        mimeType: a.mimeType,
      })),
      labels: f.labels ?? [],
      priority: f.priority?.name ?? 'Medium',
    };
  }

  // ── List available transitions for a ticket ─────────────────────────────────
  async getTransitions(issueKey: string): Promise<JiraTransition[]> {
    const res = await this.http.get(`/issue/${issueKey}/transitions`);
    return res.data.transitions.map((t: any) => ({ id: t.id, name: t.name }));
  }

  // ── Move ticket to a new status ─────────────────────────────────────────────
  async transitionTicket(issueKey: string, transitionId: string): Promise<void> {
    assertJiraWritable('change a ticket status');
    await this.http.post(`/issue/${issueKey}/transitions`, {
      transition: { id: transitionId },
    });
    console.log(`[JIRA] ${issueKey} transitioned → ID ${transitionId}`);
  }

  // ── Post a comment ──────────────────────────────────────────────────────────
  async addComment(issueKey: string, bodyText: string): Promise<void> {
    assertJiraWritable('post a comment');
    await this.http.post(`/issue/${issueKey}/comment`, {
      body: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: bodyText }],
          },
        ],
      },
    });
    console.log(`[JIRA] Comment posted on ${issueKey}`);
  }

  // ── Reassign ticket ─────────────────────────────────────────────────────────
  async assignTicket(issueKey: string, accountId: string): Promise<void> {
    assertJiraWritable('change the assignee');
    await this.http.put(`/issue/${issueKey}/assignee`, { accountId });
    console.log(`[JIRA] ${issueKey} assigned to ${accountId}`);
  }

  // ── Upload a file as an attachment ─────────────────────────────────────────
  async uploadAttachment(issueKey: string, filePath: string): Promise<{ filename: string; contentUrl: string; thumbnailUrl: string; id: string }> {
    assertJiraWritable('attach a file');
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), { filename: path.basename(filePath) });

    const res = await axios.post(
      `${this.baseUrl}/rest/api/3/issue/${issueKey}/attachments`,
      form,
      {
        auth: { username: this.email, password: this.token },
        headers: {
          ...form.getHeaders(),
          'X-Atlassian-Token': 'no-check',
          'Accept': 'application/json',
        },
      }
    );

    const att = res.data[0];
    console.log(`[JIRA] Attachment uploaded: ${att.filename} (id: ${att.id})`);
    return {
      filename: att.filename,
      contentUrl: att.content,
      thumbnailUrl: att.thumbnail ?? att.content,
      id: String(att.id),
    };
  }

  // ── Download an attachment's raw bytes (e.g. a mockup image referenced in
  // the ticket, for an asset-vs-site visual check) ────────────────────────────
  async downloadAttachment(contentUrl: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const res = await axios.get(contentUrl, {
      auth: { username: this.email, password: this.token },
      responseType: 'arraybuffer',
    });
    const contentType = res.headers['content-type'];
    return { buffer: Buffer.from(res.data), mimeType: typeof contentType === 'string' ? contentType : 'image/png' };
  }

  // ── Post a rich ADF comment ─────────────────────────────────────────────────
  async addCommentAdf(issueKey: string, adfBody: object): Promise<void> {
    assertJiraWritable('post a comment');
    await this.http.post(`/issue/${issueKey}/comment`, { body: adfBody });
    console.log(`[JIRA] Comment posted on ${issueKey}`);
  }

  // ── Read every comment on a ticket (oldest first) ───────────────────────────
  // Used by the JIRA Checker to read prior QA comments in full before a pass
  // (Post-Check Standard hard rule #1) and to spot an existing comment for the
  // same pass.
  async getComments(issueKey: string): Promise<JiraComment[]> {
    const res = await this.http.get(`/issue/${issueKey}/comment`, { params: { maxResults: 100, orderBy: 'created' } });
    return ((res.data?.comments ?? []) as any[]).map(c => ({
      id: String(c.id),
      authorAccountId: c.author?.accountId ?? null,
      authorName: String(c.author?.displayName ?? ''),
      created: String(c.created ?? ''),
      bodyText: adfToText(c.body),
    }));
  }

  // ── Revise an existing comment in place (never post a second one) ───────────
  async updateCommentAdf(issueKey: string, commentId: string, adfBody: object): Promise<void> {
    assertJiraWritable('revise a comment');
    await this.http.put(`/issue/${issueKey}/comment/${commentId}`, { body: adfBody });
    console.log(`[JIRA] Comment ${commentId} revised on ${issueKey}`);
  }

  // ── Read-only lookups used to build/validate a new bug ticket ───────────────
  // The account the API token belongs to (the default assignee for new bugs).
  async getMyself(): Promise<{ accountId: string; displayName: string }> {
    const res = await this.http.get('/myself');
    return { accountId: String(res.data.accountId), displayName: String(res.data.displayName ?? '') };
  }

  // Active human accounts matching a name — used to look the default developer
  // up by name rather than guessing an account id (Bug Ticket Standard).
  async searchUsers(query: string): Promise<Array<{ accountId: string; displayName: string }>> {
    const res = await this.http.get('/user/search', { params: { query, maxResults: 10 } });
    return (res.data as any[])
      .filter(u => u.accountType === 'atlassian' && u.active !== false)
      .map(u => ({ accountId: String(u.accountId), displayName: String(u.displayName ?? '') }));
  }

  // The ONLY method here that creates an issue. Callers must already hold the
  // user's explicit approval of the exact ticket (see gui/jira-ticket.ts).
  async createIssue(fields: Record<string, unknown>): Promise<{ key: string; url: string }> {
    assertJiraWritable('create a ticket');
    const res = await this.http.post('/issue', { fields });
    const key = String(res.data.key);
    console.log(`[JIRA] Created ${key}`);
    return { key, url: `${this.baseUrl}/browse/${key}` };
  }

  // Relate two issues (default type "Relates"), e.g. a bug filed at post-check
  // to the implementation ticket it was found on (Protocol §4.8/§5.4).
  async linkIssues(newIssueKey: string, originalIssueKey: string, typeName = 'Relates'): Promise<void> {
    assertJiraWritable('link two tickets');
    await this.http.post('/issueLink', {
      type: { name: typeName },
      inwardIssue: { key: newIssueKey },
      outwardIssue: { key: originalIssueKey },
    });
    console.log(`[JIRA] Linked ${newIssueKey} ↔ ${originalIssueKey}`);
  }

  // Read-only JQL search. Used only by the JIRA Checker's "Load queue" button,
  // never on a timer or on page load.
  async searchTickets(jql: string, maxResults = 50): Promise<Array<{ key: string; summary: string; status: string; projectKey: string }>> {
    const res = await this.http.get('/search/jql', {
      params: { jql, maxResults, fields: 'summary,status,project' },
    });
    return ((res.data?.issues ?? []) as any[]).map(i => ({
      key: String(i.key),
      summary: String(i.fields?.summary ?? ''),
      status: String(i.fields?.status?.name ?? ''),
      projectKey: String(i.fields?.project?.key ?? String(i.key).split('-')[0]),
    }));
  }

  // The Affects / Fix version NAMES currently on a ticket, for reading a newly
  // created ticket back and comparing (Bug Ticket Standard: the edit response
  // does not echo the version fields).
  async getIssueVersions(issueKey: string): Promise<{ affects: string[]; fix: string[] }> {
    const res = await this.http.get(`/issue/${issueKey}`, { params: { fields: 'versions,fixVersions' } });
    const names = (v: unknown) => ((v ?? []) as any[]).map(x => String(x?.name ?? ''));
    return { affects: names(res.data?.fields?.versions), fix: names(res.data?.fields?.fixVersions) };
  }

  async getProjectVersions(projectKey: string): Promise<Array<{ id: string; name: string; released: boolean; archived: boolean }>> {
    const res = await this.http.get(`/project/${encodeURIComponent(projectKey)}/versions`);
    return (res.data as any[]).map(v => ({ id: String(v.id), name: String(v.name), released: Boolean(v.released), archived: Boolean(v.archived) }));
  }

  // What the project's create-issue screen offers for one issue type: which
  // fields exist, which are required, and the allowed option names (priority
  // etc.). Null when the project has no issue type by that name.
  async getIssueTypeFields(
    projectKey: string,
    issueTypeName = 'Bug',
  ): Promise<{ issueTypeId: string; fields: Record<string, { required: boolean; allowedValues: string[] }> } | null> {
    const key = encodeURIComponent(projectKey);
    const types = await this.http.get(`/issue/createmeta/${key}/issuetypes`, { params: { maxResults: 100 } });
    const type = ((types.data?.issueTypes ?? types.data?.values ?? []) as any[]).find(t => t.name === issueTypeName);
    if (!type) return null;
    const meta = await this.http.get(`/issue/createmeta/${key}/issuetypes/${type.id}`, { params: { maxResults: 100 } });
    const fields: Record<string, { required: boolean; allowedValues: string[] }> = {};
    for (const f of (meta.data?.fields ?? meta.data?.values ?? []) as any[]) {
      fields[String(f.fieldId)] = {
        required: Boolean(f.required),
        allowedValues: Array.isArray(f.allowedValues) ? f.allowedValues.map((v: any) => String(v.name ?? v.value ?? v.id)) : [],
      };
    }
    return { issueTypeId: String(type.id), fields };
  }

  // ── Helper: print transition IDs (run once to find your IDs) ───────────────
  async printTransitions(issueKey: string): Promise<void> {
    const transitions = await this.getTransitions(issueKey);
    console.log(`\nAvailable transitions for ${issueKey}:`);
    transitions.forEach(t => console.log(`  ID: ${t.id}  →  ${t.name}`));
  }
}
