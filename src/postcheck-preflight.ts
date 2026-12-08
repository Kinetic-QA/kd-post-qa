// Read-only rehearsal for a real post-check. Never writes to Jira.
//   npx ts-node src/postcheck-preflight.ts            -> lists tickets a post-check could start on
//   npx ts-node src/postcheck-preflight.ts SNG-123    -> shows the status moves the checker would make
import * as dotenv from 'dotenv';
dotenv.config();
import { JiraClient } from './jira-client';
import { postCheckTransitionPlan, resolveTransition, TRANSITION_NAMES } from '../gui/jira-checker-support';

const key = process.argv[2];

(async () => {
  const jira = new JiraClient();
  if (!key) {
    const rows = await jira.searchTickets('status in ("Approved", "Production QA", "Post Release QA") ORDER BY updated DESC', 30);
    if (!rows.length) { process.stdout.write('No ticket is on Approved, Production QA or Post Release QA right now.\n'); return; }
    for (const r of rows) process.stdout.write(`${r.key}\t${r.status}\t${r.summary}\n`);
    return;
  }
  const t = await jira.getTicket(key);
  const plan = postCheckTransitionPlan(t.status);
  process.stdout.write(`${key} is "${t.status}".\n`);
  if (!plan) { process.stdout.write('A post-check does not start from this status: the checker would stop and ask.\n'); return; }
  const offered = await jira.getTransitions(key);
  process.stdout.write(`Jira offers now: ${offered.map(o => `${o.name} (${o.id})`).join(', ')}\n`);
  if (plan.start) {
    const r = resolveTransition(offered, plan.start);
    process.stdout.write(`Start: ${TRANSITION_NAMES[plan.start]} -> ${'id' in r ? 'OK, id ' + r.id : 'WOULD NOT SEND: ' + r.error}\n`);
    process.stdout.write(`Close: "${TRANSITION_NAMES[plan.close]}" is offered only after the start move, so it is checked then.\n`);
  } else {
    const r = resolveTransition(offered, plan.close);
    process.stdout.write(`Close: ${TRANSITION_NAMES[plan.close]} -> ${'id' in r ? 'OK, id ' + r.id : 'WOULD NOT SEND: ' + r.error}\n`);
  }
})().catch(e => { process.stderr.write(String(e?.message ?? e) + '\n'); process.exit(1); });
