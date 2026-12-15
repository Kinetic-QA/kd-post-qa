// JIRA Checker review workspace. Drives the existing checker (app.js exposes
// window.JiraChecker and emits jira:* events) and adds the review layer on top:
// ticket list + queue, saved runs, findings, "Decision needed", and a comment
// preview whose Post button stays off until every question is answered.
// All ticket text is untrusted, so everything is built with textContent.
(function jiraReviewPage() {
  const L = window.JiraReviewLogic;
  const root = document.getElementById('jr-root');
  if (!root || !L || !window.JiraChecker) return;

  const $ = id => document.getElementById(id);
  const form = $('jr-search-form');
  const keyInput = $('jira-key-input');
  const loadBtn = $('jira-load-btn');
  const searchError = $('jr-search-error');
  const listEl = $('jr-list');
  const recentEl = $('jr-recent-list');
  const filterEl = $('jr-filter');
  const queueBtn = $('jr-load-queue');
  const detailEl = $('jr-detail');
  const footEl = $('jr-foot');
  const standardsEl = $('jr-standards');
  const modeBadge = $('jr-mode-badge');

  const state = {
    config: { jql: '', postingEnabled: false, me: '' },
    queue: { loaded: false, loading: false, tickets: [], error: '' },
    recent: [],
    session: {},          // key -> title, for tickets loaded during this visit
    selectedKey: null,
    startAsk: null,       // the on-page "start the check?" question: { resolve }
    marketStep: null,     // several markets: { index, total, market } while one is being checked
    startInfo: null,      // the VPN and ticket-status answers read for it
    prog: null,           // the preparatory checks panel: { key, phase, rows, done, waiting }
    pending: null,        // a run waiting for the one "Submit decisions": { run, data }
    answerCheck: null, confirmUnresolved: false,
    ticketData: null,     // the live /jira/ticket answer for the selected ticket
    run: null,            // the run being shown
    runs: [],             // stored runs for the selected ticket, newest first
    saved: false,         // true when showing a stored run (nothing live behind it)
    busy: false,
    progress: '',
    loadError: '',
    standards: null,
  };

  // ── small helpers ──────────────────────────────────────────────────────────
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const fmt = iso => { try { return new Date(iso).toLocaleString(); } catch { return String(iso || ''); } };
  const say = msg => { footEl.textContent = msg || ''; };
  async function api(path, opts) {
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }
  const jsonOpts = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  function nextEvent(names) {
    return new Promise(resolve => {
      const handlers = names.map(n => {
        const fn = ev => { names.forEach((m, i) => document.removeEventListener(m, handlers[i])); resolve({ name: n, detail: ev.detail }); };
        document.addEventListener(n, fn);
        return fn;
      });
    });
  }

  // ── list pane ──────────────────────────────────────────────────────────────
  function savedFor(key) { return state.recent.find(r => r.key === key); }

  function listEntries() {
    const map = new Map();
    for (const t of state.queue.tickets) map.set(t.key, { key: t.key, title: t.summary });
    for (const [key, title] of Object.entries(state.session)) if (!map.has(key)) map.set(key, { key, title });
    return [...map.values()];
  }

  function renderList() {
    listEl.textContent = '';
    const filter = filterEl.value;
    const entries = listEntries().filter(e => {
      if (filter === 'all') return true;
      const s = savedFor(e.key);
      if (!s) return false;
      return filter === 'passed' ? s.outcome === 'passed' : s.outcome === 'attention';
    });
    if (state.queue.loading) { listEl.append(h('div', { class: 'jr-empty', text: 'Loading the Ready For QA queue…' })); return; }
    if (state.queue.error) listEl.append(h('div', { class: 'jr-empty jr-error', role: 'alert', text: state.queue.error }));
    if (entries.length === 0) {
      listEl.append(h('div', { class: 'jr-empty', text: state.queue.loaded
        ? (filter === 'all' ? 'No tickets in Ready For QA.' : 'No tickets match this filter.')
        : 'Click “Load queue” to list Ready For QA tickets, or load a ticket by key.' }));
      return;
    }
    for (const e of entries) {
      const s = savedFor(e.key);
      listEl.append(h('button', {
        type: 'button', class: 'jr-ticket', 'aria-pressed': String(e.key === state.selectedKey),
        onclick: () => (state.busy ? null : loadReview(e.key)),
      }, h('span', { class: 'jr-key', text: e.key }), h('span', { class: 'jr-title', text: e.title || '' })));
    }
  }

  function renderRecent() {
    recentEl.textContent = '';
    // Earlier results stay out of sight while a check is being prepared or run.
    if (state.busy || (state.run && (state.run.state === 'running' || state.run.state === 'collecting'))) {
      recentEl.append(h('div', { class: 'jr-meta', text: 'Earlier checks are hidden while a check is in progress.' }));
      return;
    }
    if (state.recent.length === 0) { recentEl.append(h('div', { class: 'jr-meta', text: 'No checks saved yet.' })); return; }
    for (const r of state.recent) {
      recentEl.append(h('button', {
        type: 'button', class: 'jr-ticket', onclick: () => (state.busy ? null : openSaved(r.key)),
      }, h('span', { class: 'jr-key', text: `${r.key} · ${fmt(r.lastRunAt)}` }), h('span', { class: 'jr-meta', text: `${r.title ? r.title + ' — ' : ''}${r.summary}` })));
    }
  }

  async function refreshRecent() {
    try { state.recent = (await api('/jira/review/recent')).recent; } catch { /* the list is a convenience */ }
    renderRecent();
    renderList();
  }

  // ── detail pane ────────────────────────────────────────────────────────────
  function workflowStrip(run) {
    const waiting = (run.decisions || []).some(d => !d.answer || d.unresolved || (d.needsRecheck && !d.recheckedAt));
    const hasQuestions = (run.decisions || []).length > 0;
    const steps = [
      [run.state === 'running' ? '● Running the initial check' : '✓ Initial test complete', run.state === 'running'],
      [hasQuestions ? (!run.decisions.some(d => d.answer) ? 'Questions not asked' : waiting ? '● Decision needed' : '✓ Decisions recorded') : '✓ Review ready', hasQuestions && waiting && run.decisions.some(d => d.answer)],
      [run.state === 'posted' ? '✓ Comment posted' : 'Comment preview', false],
    ];
    return h('div', { class: 'jr-workflow', 'aria-label': 'Progress' }, steps.map(([t, cur]) => h('span', { class: cur ? 'jr-current' : '', text: t })));
  }

  function findingEl(f) {
    return h('div', { class: 'jr-finding' },
      h('span', { class: `jr-fstatus ${f.status}`, text: `${f.status === 'passed' ? '✓' : f.status === 'issue' ? '!' : '?'} ${L.STATUS_LABEL[f.status]}` }),
      h('strong', { text: f.title }),
      (f.expected || f.observed) ? h('div', { class: 'jr-evidence' }, [f.expected, f.observed].filter(Boolean).join('\n')) : null,
      f.evidence && f.evidence.length ? h('div', { class: 'jr-meta', text: `Evidence: ${f.evidence.join(', ')}` }) : null);
  }

  // The questions the checker cannot settle on its own. They are asked together,
  // inside the preparatory checks, and ONE button submits them all: the automated
  // check starts only after that, so every answer is in before anything runs.
  function questionEl(run, d, problem) {
    const wrap = h('div', { class: 'jr-q' + (problem ? ' jr-q-missing' : '') });
    wrap.append(h('p', {}, h('strong', { text: d.question })));
    wrap.append(h('details', {}, h('summary', { text: 'Why the checker is asking' }), h('div', { class: 'jr-evidence', text: d.why || '' })));
    const text = h('textarea', { 'aria-label': 'Your own answer', placeholder: 'Enter the link, clarification, or note…', rows: '3' });
    text.value = d.text || '';
    text.disabled = d.choice !== 'custom';
    text.addEventListener('input', () => { d.text = text.value; });
    if (d.multi) {
      // Several answers allowed (for example, every market to check): tick boxes, not a pick-one list.
      const picked = new Set(d.choice && d.choice !== 'unresolved' ? d.choice.split(', ') : []);
      const fsm = h('fieldset', {}, h('legend', { text: 'Tick every one that applies' }));
      const boxes = [];
      const un = h('input', { type: 'checkbox', value: 'unresolved' });
      un.checked = d.choice === 'unresolved';
      for (const o of d.options || []) {
        const input = h('input', { type: 'checkbox', value: o });
        input.checked = picked.has(o);
        input.addEventListener('change', () => {
          if (input.checked) picked.add(o); else picked.delete(o);
          un.checked = false;
          d.choice = (d.options || []).filter(x => picked.has(x)).join(', ');
        });
        boxes.push(input);
        fsm.append(h('label', { class: 'jr-radio' }, input, o));
      }
      un.addEventListener('change', () => {
        if (un.checked) { picked.clear(); boxes.forEach(b => { b.checked = false; }); d.choice = 'unresolved'; } else d.choice = '';
      });
      fsm.append(h('label', { class: 'jr-radio' }, un, 'Leave unresolved for now'));
      wrap.append(fsm);
      if (problem) wrap.append(h('div', { class: 'jr-error', role: 'alert', text: 'Tick at least one, or leave it unresolved.' }));
      return wrap;
    }
    const fs = h('fieldset', {}, h('legend', { text: 'Your decision' }));
    const choose = value => { d.choice = value; text.disabled = value !== 'custom'; if (value === 'custom') text.focus(); };
    for (const o of [...(d.options || []).map(x => ({ value: x, label: x })), { value: 'custom', label: 'Type my own answer' }, { value: 'unresolved', label: 'Leave unresolved for now' }]) {
      const input = h('input', { type: 'radio', name: `jr-dec-${d.id}`, value: o.value });
      input.checked = d.choice === o.value;
      input.addEventListener('change', () => choose(o.value));
      fs.append(h('label', { class: 'jr-radio' }, input, o.label));
      if (o.value === 'custom') fs.append(text);
    }
    wrap.append(fs);
    if (problem) wrap.append(h('div', { class: 'jr-error', role: 'alert', text: problem }));
    return wrap;
  }

  function questionnaireEl(run) {
    const decisions = run.decisions || [];
    // Choosing a market can make an otherwise unreadable ticket checkable.
    const canRun = !state.pending || !state.pending.data || state.pending.data.ready || decisions.some(d => d.id === 'geo-choice');
    const box = h('section', { class: 'jr-decision jp-questions', 'aria-labelledby': 'jr-q-h' });
    const answered = decisions.filter(d => !L.validateAnswer(d.choice, d.text)).length;
    box.append(h('div', { class: 'jr-decision-title' }, h('h3', { id: 'jr-q-h', text: canRun ? 'Decisions needed before the check' : 'Questions about this ticket' }),
      h('span', { class: 'jr-pill', text: `${answered} of ${decisions.length} answered` })));
    box.append(h('p', { class: 'jr-meta', text: canRun ? 'Answer every question, then press “Submit decisions”. The automated check starts only after you submit. Your answers apply to this check and do not change the Jira requirements.' : 'The automated check cannot run for this ticket (see the preparatory checks above). Answer every question, then press “Save answers”. Nothing is checked or posted, and your answers do not change the Jira requirements.' }));
    const verdict = state.answerCheck || { missing: {} };
    decisions.forEach(d => box.append(questionEl(run, d, verdict.missing[d.id])));
    const err = h('div', { class: 'jr-error', role: 'alert', text: verdict.missingCount ? `${verdict.missingCount} question${verdict.missingCount === 1 ? ' is' : 's are'} still unanswered — answer ${verdict.missingCount === 1 ? 'it' : 'them'} above, then submit again.` : '' });
    if (state.confirmUnresolved) {
      const left = decisions.filter(d => d.choice === 'unresolved');
      box.append(h('div', { class: 'jr-note jr-warn', role: 'alert' },
        h('strong', { text: 'Please confirm before the check starts' }),
        h('p', { text: `${left.length} question${left.length === 1 ? ' is' : 's are'} left unresolved. ${canRun ? 'The check can still run, but the result' : 'The result'} will say it could not be confirmed and the comment cannot be posted until ${left.length === 1 ? 'it is' : 'they are'} answered:` }),
        h('ul', { class: 'jr-reasons' }, left.map(d => h('li', { text: d.question }))),
        h('div', { class: 'jr-postrow' },
          h('button', { type: 'button', class: 'jr-primary', disabled: state.busy, text: canRun ? 'Start the check anyway' : 'Save anyway', onclick: () => submitDecisions(run, true) }),
          h('button', { type: 'button', disabled: state.busy, text: 'Go back and answer', onclick: () => { state.confirmUnresolved = false; render(); } }))));
    } else {
      box.append(err, h('div', { class: 'jr-postrow' },
        h('button', { type: 'button', class: 'jr-primary', disabled: state.busy, text: canRun ? 'Submit decisions & start check' : 'Save answers', onclick: () => submitDecisions(run, false) }),
        h('span', { class: 'jr-meta', text: canRun ? 'One submit for all the questions above.' : 'One save for all the questions above.' })));
    }
    return box;
  }

  // After the check: what was decided, read-only, with the preparatory checks.
  function decisionsRecordedEl(run) {
    const asked = run.decisions.some(d => d.answer);
    const box = h('section', { class: 'jr-decision', 'aria-labelledby': 'jr-dr-h' }, h('h3', { id: 'jr-dr-h', text: asked ? 'Decisions recorded' : 'Questions not asked' }));
    if (!asked) box.append(h('p', { class: 'jr-meta', text: 'The check could not run for this ticket, so these questions were not asked and nothing was decided. Nothing can be chosen here. Fix what the check results say is missing, then press “Recheck ticket”.' }));
    run.decisions.forEach(d => box.append(h('div', { class: 'jr-answer' },
      h('div', {}, h('strong', { text: d.question })),
      h('div', { class: 'jr-saved', text: d.answer ? (d.unresolved ? 'Left unresolved' : d.answer) : 'Not asked.' }),
      d.answer ? h('span', { class: 'jr-meta', text: `${d.answeredBy || 'Reviewer'} · ${fmt(d.answeredAt)}` }) : null)));
    return box;
  }

  // How the interpreter used each answer, and which sources it read to decide.
  function answerNotesEl(run) {
    const box = h('section', { class: 'jr-decision', 'aria-labelledby': 'jr-an-h' }, h('h3', { id: 'jr-an-h', text: 'How your answers were used' }));
    (run.answerNotes || []).forEach(n => box.append(h('div', { class: 'jr-answer' },
      h('div', {}, h('strong', { text: `${n.market ? `[${n.market}] ` : ''}${n.question}` })),
      h('div', { class: 'jr-saved', text: `You answered: ${n.answer}` }),
      h('div', { class: 'jr-meta', text: n.effect }))));
    const read = (run.toolTrace || []).map(t => `${t.market ? `[${t.market}] ` : ''}${t.text}`);
    box.append(h('div', { class: 'jr-meta', text: read.length ? `What the checker looked up to decide: ${read.join('; ')}.` : 'The checker did not need to look anything up.' }));
    return box;
  }

  function commentEl(run) {
    const gate = L.evaluateGate(run, { saved: state.saved });
    const box = h('section', { class: 'jr-comment', 'aria-labelledby': 'jr-comment-h' }, h('h3', { id: 'jr-comment-h', text: 'Comment preview' }));
    const unanswered = (run.decisions || []).filter(d => !d.answer || d.unresolved).length;
    box.append(h('p', { class: 'jr-meta', text: run.state === 'posted' ? `Posted ${fmt(run.postedAt)}` : unanswered ? `Draft · waiting for ${unanswered} decision${unanswered === 1 ? '' : 's'}` : state.saved ? 'Saved draft' : 'Ready for review' }));
    box.append(h('pre', { text: run.commentDraft || 'No comment draft yet.' }));
    const live = state.config.postingEnabled;
    const btn = h('button', {
      type: 'button', class: 'jr-primary', disabled: !gate.canPost,
      text: live ? 'Post comment & update status' : 'Post comment (dry run — nothing is sent)',
      onclick: () => postComment(run),
    });
    const row = h('div', { class: 'jr-postrow' }, btn, h('span', { class: 'jr-meta', text: gate.canPost
      ? (live ? 'Also moves the ticket the way the existing Commit does. Review the draft before posting.' : 'Dry run: the comment is logged, not sent, until real posting is switched on.')
      : gate.reasons[0] }));
    box.append(row);
    if (!gate.canPost && gate.reasons.length > 1) box.append(h('ul', { class: 'jr-reasons' }, gate.reasons.map(r => h('li', { text: r }))));
    if (run.phase === 'post-check' && run.state !== 'posted' && run.findings.some(f => f.status === 'issue')) {
      box.append(h('p', { class: 'jr-meta', text: 'This post-check found issues: draft the new bug ticket(s) in “Ticket details” below, or tick “file by hand”, before posting.' }));
    }
    return box;
  }

  function renderDetail() {
    detailEl.textContent = '';
    if (state.busy && !state.run) {
      detailEl.append(state.prog ? progressPanel() : h('div', { class: 'jr-progress', role: 'status', text: state.progress || 'Working…' }));
      return;
    }
    if (state.loadError) { detailEl.append(h('p', { class: 'jr-error', role: 'alert', text: state.loadError })); return; }
    const run = state.run;
    if (!run && state.ticketData) {
      const td = state.ticketData;
      detailEl.append(
        h('div', { class: 'jr-detailtop' },
          h('div', {}, h('span', { class: 'jr-key', text: td.key }), h('h3', { text: td.summary || '' }), h('span', { class: 'jr-meta', text: td.status || '' })),
          h('div', { class: 'jr-actions' }, h('button', { type: 'button', class: 'jr-primary', disabled: state.busy, onclick: () => startReview(td.key), text: 'Run checker' }))),
        h('p', { text: 'The ticket is loaded. Press “Run checker” to run the preparatory checks, then the automated check.' }));
      return;
    }
    if (!run) {
      detailEl.append(h('p', { text: 'Select a ticket, load one by key, or open a recent check.' }));
      return;
    }
    const meta = state.ticketData || {};
    const phase = L.phaseLabel(run.phase, run.retest);
    const top = h('div', { class: 'jr-detailtop' },
      h('div', {}, h('span', { class: 'jr-key', text: run.key }), h('h3', { text: run.title || '' }),
        h('span', { class: 'jr-meta', text: `${run.jiraStatus || meta.status || ''}${state.saved ? ' · Saved result' : ''}` })),
      h('div', { class: 'jr-actions' },
        (state.runs.length > 1 && run.state !== 'running' && run.state !== 'collecting') ? (() => {
          const sel = h('select', { class: 'jr-history', 'aria-label': 'Past runs' }, state.runs.map(r => h('option', { value: r.id, text: `${fmt(r.startedAt)} — ${r.summary || ''}` })));
          sel.value = run.id;
          sel.addEventListener('change', () => viewRun(sel.value));
          return sel;
        })() : null,
        (run.state === 'running' || run.state === 'collecting') ? null
          : h('button', { type: 'button', class: 'jr-primary', disabled: state.busy, onclick: () => startReview(run.key, { reload: true }), text: 'Recheck ticket' })));
    detailEl.append(top);
    // Nothing is shown as a result until the check has really run: while the
    // preparatory checks, the questions and the check itself are under way, only
    // the progress panel (and the questions) appear.
    const checked = run.state !== 'running' && run.state !== 'collecting';
    if (checked) {
      detailEl.append(h('div', { class: 'jr-summary' }, h('span', { class: 'jr-pill', text: phase }), h('span', { class: 'jr-pill', text: run.summary }),
        h('span', { class: 'jr-pill', text: `Review run ${fmt(run.startedAt)}` })));
    }
    if (state.prog && state.prog.key === run.key) detailEl.append(progressPanel());
    if (state.startAsk) detailEl.append(confirmStartEl());
    else if (state.busy) detailEl.append(h('div', { class: 'jr-progress', role: 'status', text: state.progress || 'Working…' }));
    if (run.state === 'collecting') { detailEl.append(questionnaireEl(run)); return; }
    if (!checked) return;
    detailEl.append(workflowStrip(run));
    if ((run.decisions || []).length) detailEl.append(decisionsRecordedEl(run));
    if ((run.answerNotes || []).length || (run.toolTrace || []).length) detailEl.append(answerNotesEl(run));
    detailEl.append(h('h3', { text: 'Check results' }));
    if (run.findings.length === 0) detailEl.append(h('p', { text: 'No findings yet.' }));
    run.findings.forEach(f => detailEl.append(findingEl(f)));
    detailEl.append(commentEl(run));
  }

  function render() {
    renderList();
    renderRecent();
    renderDetail();
  }

  // ── persistence ────────────────────────────────────────────────────────────
  function runSnapshot(run) {
    return {
      id: run.id, startedAt: run.startedAt, finishedAt: run.finishedAt || null, state: run.state, phase: run.phase, retest: run.retest || false,
      summary: run.summary, outcome: run.outcome, standards: run.standards || [], findings: run.findings, decisions: run.decisions,
      commentDraft: run.commentDraft, platformsChecked: run.platformsChecked || [], postedAt: run.postedAt || null, postedBy: run.postedBy || null,
      dryRunAt: run.dryRunAt || null, answerNotes: run.answerNotes || [], toolTrace: run.toolTrace || [],
    };
  }

  async function persist(run) {
    run.summary = L.summarizeFindings(run.findings);
    run.outcome = L.outcomeOf(run.findings);
    try {
      await api('/jira/review/runs', jsonOpts('PUT', { meta: { key: run.key, title: run.title, jiraStatus: run.jiraStatus, phase: run.phase }, run: runSnapshot(run) }));
      const at = state.runs.findIndex(r => r.id === run.id);
      if (at >= 0) state.runs[at] = runSnapshot(run); else state.runs.unshift(runSnapshot(run));
      refreshRecent();
    } catch (e) {
      say(`Could not save this run: ${e.message}`);
    }
  }

  // ── review flow ────────────────────────────────────────────────────────────
  function showProgress(text) { state.progress = text; if (state.busy) renderDetail(); }

  // ── The preparatory checks panel: what is being checked, and how each row came out ──
  function setRow(id, st, detail) {
    const r = state.prog && state.prog.rows.find(x => x.id === id);
    if (!r) return;
    r.state = st;
    if (detail != null) r.detail = detail;
    if (state.busy) renderDetail();
  }
  const ROW_SYMBOL = { passed: '✓', confirm: '?', problem: '!', checking: '…', waiting: '○' };
  const ROW_PILL = { passed: 'Passed', confirm: 'Needs confirmation', problem: 'Problem', checking: 'Checking…', waiting: 'Waiting' };
  function progressPanel() {
    const p = state.prog;
    const sum = L.progressSummary(p.rows, { done: p.done, text: state.progress, waiting: p.waiting });
    const bar = h('div', { class: 'jp-bar' });
    bar.style.width = sum.percent + '%';
    return h('section', { class: 'jp-window', 'aria-label': 'Check progress' },
      h('div', { class: 'jp-head' }, h('div', { class: 'jp-eyebrow', text: 'JIRA CHECKER · ' + p.key }), h('h3', { text: 'Preparatory checks' })),
      h('div', { class: 'jp-status', role: 'status' },
        h('strong', { text: sum.current }), h('small', { text: sum.count }),
        h('div', { class: 'jp-track', role: 'progressbar', 'aria-label': 'Checks processed', 'aria-valuemin': '0', 'aria-valuemax': String(sum.total), 'aria-valuenow': String(sum.processed) }, bar)),
      h('ul', { class: 'jp-list', 'aria-label': 'Check activity' }, p.rows.map(r => h('li', { class: 'jp-row jp-' + r.state },
        h('span', { class: 'jp-sym', 'aria-hidden': 'true', text: ROW_SYMBOL[r.state] }),
        h('div', {}, h('div', { class: 'jp-name', text: r.name }), h('div', { class: 'jp-detail', text: r.detail })),
        h('span', { class: 'jp-pill', text: ROW_PILL[r.state] })))),
      sum.needsDecision ? h('div', { class: 'jp-decision' }, h('strong', { text: 'Decision needed' }), h('p', { text: 'Read the rows marked above, and answer any questions below, before posting anything.' })) : null,
      h('div', { class: 'jp-foot' }, h('span', { text: sum.footer })));
  }

  // "Load ticket" only loads and shows the ticket. The preparatory checks and the
  // automated check start when the person presses "Run checker" (or "Recheck ticket").
  async function loadReview(rawKey) {
    const key = String(rawKey).toUpperCase();
    state.busy = true; state.saved = false; state.run = null; state.loadError = ''; state.ticketData = null; state.prog = null; state.pending = null; state.confirmUnresolved = false; state.answerCheck = null;
    state.selectedKey = key; searchError.textContent = ''; say('');
    loadBtn.disabled = true; queueBtn.disabled = true;
    showProgress(`Loading ${key} from Jira…`); render();
    try {
      const loadedP = nextEvent(['jira:loaded', 'jira:loaderror']);
      window.JiraChecker.load(key);
      const loaded = await loadedP;
      if (loaded.name === 'jira:loaderror') {
        state.loadError = loaded.detail.status === 404
          ? `${key} was not found, or could not be read from Jira: ${loaded.detail.error}`
          : loaded.detail.error;
        searchError.textContent = state.loadError;
        return;
      }
      state.ticketData = loaded.detail.data;
      state.session[key] = state.ticketData.summary;
      const legacy = document.getElementById('jr-legacy');
      if (legacy) legacy.hidden = false;
      const known = await api(`/jira/review/runs?key=${encodeURIComponent(key)}`).catch(() => ({ ticket: null }));
      state.runs = known.ticket ? known.ticket.runs : [];
      say(`${key} is loaded. Press “Run checker” to start the checks.`);
    } finally {
      state.busy = false; loadBtn.disabled = false; queueBtn.disabled = false; state.progress = '';
      render();
    }
  }

  async function startReview(rawKey, opts) {
    const key = String(rawKey).toUpperCase();
    // Reuse the ticket that was loaded a moment ago (a second slow read is not needed);
    // "Recheck ticket" always reads it again from Jira.
    const reuse = !(opts && opts.reload) && state.ticketData && state.ticketData.key === key;
    state.busy = true; state.saved = false; state.run = null; state.loadError = ''; if (!reuse) state.ticketData = null; state.pending = null; state.confirmUnresolved = false; state.answerCheck = null;
    state.selectedKey = key; searchError.textContent = ''; say('');
    loadBtn.disabled = true; queueBtn.disabled = true;
    state.prog = { key, phase: 'pre-check', rows: L.progressRows(), done: false };
    showProgress(reuse ? 'Starting the preparatory checks…' : `Loading ${key} from Jira…`); render();
    try {
      // 1. Load the ticket through the existing checker (skipped when it was just loaded).
      let data;
      if (reuse) {
        setRow('load', 'passed', 'Ticket details were loaded when you opened the ticket.');
        data = state.ticketData;
      } else {
      setRow('load', 'checking', 'Loading ticket details from Jira…');
      showProgress(`Loading ${key} from Jira…`);
      const loadedP = nextEvent(['jira:loaded', 'jira:loaderror']);
      window.JiraChecker.load(key);
      const loaded = await loadedP;
      if (loaded.name === 'jira:loaderror') {
        state.loadError = loaded.detail.status === 404
          ? `${key} was not found, or could not be read from Jira: ${loaded.detail.error}`
          : loaded.detail.error;
        searchError.textContent = state.loadError;
        setRow('load', 'problem', state.loadError);
        return;
      }
      setRow('load', 'passed', 'Ticket description, comments and attachments loaded.');
      data = loaded.detail.data;
      state.ticketData = data;
      }
      // 2. Standards are re-read at the start of every run, never taken from a cache.
      let standards = [];
      setRow('standards', 'checking', 'Reading the relevant Confluence standards…');
      showProgress('Re-reading the Confluence QA standards…');
      try {
        const s = await api('/jira/review/standards', { method: 'POST' });
        standards = s.pages.filter(p => p.version != null).map(p => ({ title: p.title, version: p.version }));
        const flags = [...(s.drift || []), ...(s.warning ? [s.warning] : [])];
        standardsEl.hidden = false;
        standardsEl.className = `jr-note${flags.length ? ' jr-warn' : ''}`;
        standardsEl.textContent = flags.length ? flags.join(' ') : `Confluence standards re-read at ${new Date().toLocaleTimeString()} (${standards.length} pages).`;
        const named = standards.map(x => `${x.title} (v${x.version})`).join('; ');
        setRow('standards', flags.length ? 'confirm' : 'passed', flags.length ? flags.join(' ') : `Re-read ${standards.length} QA Knowledge Base pages from Confluence: ${named}. None has changed since the checks were written.`);
      } catch (e) {
        standardsEl.hidden = false; standardsEl.className = 'jr-note jr-warn';
        standardsEl.textContent = `Could not re-read the Confluence standards (${e.message}). The check may follow out-of-date rules — tell whoever maintains the checker.`;
        setRow('standards', 'confirm', 'Could not re-read the Confluence standards — the check may follow out-of-date rules.');
      }

      const legacy = document.getElementById('jr-legacy');
      if (legacy) legacy.hidden = false;
      state.session[key] = data.summary;

      const run = {
        id: `run-${Date.now()}`, key, title: data.summary, jiraStatus: data.status, phase: data.phase || (/production|approved/i.test(data.status) ? 'post-check' : 'pre-check'),
        retest: Boolean(data.retest), startedAt: new Date().toISOString(), state: 'running', standards,
        findings: [], decisions: (data.decisions || []).map(d => ({ ...d, choice: '', text: '', answer: '', unresolved: false })),
        commentDraft: '', platformsChecked: data.checkedPlatforms || [],
      };
      if ((data.geoOptions || []).length) {
        run.decisions.unshift({
          id: 'geo-choice', needsRecheck: false, choice: '', text: '', answer: '', unresolved: false,
          multi: true,
          question: `This ticket lists several markets (${data.geoOptions.join(', ')}). Which markets should this check run against?`,
          why: 'The checker runs one market at a time and never guesses. The address to test and the VPN location both depend on the market. Tick every market to check: they run one after another, and you switch the VPN in between.',
          options: data.geoOptions,
        });
      }
      state.run = run;
      const known = await api(`/jira/review/runs?key=${encodeURIComponent(key)}`).catch(() => ({ ticket: null }));
      state.runs = known.ticket ? known.ticket.runs : [];

      const sr = L.scopeRefsRows(data);
      setRow('scope', sr.scope.state, sr.scope.detail);
      setRow('refs', sr.refs.state, sr.refs.detail);
      if ((data.geoOptions || []).length) setRow('refs', 'confirm', `Several markets are listed (${data.geoOptions.join(', ')}). The address is checked once you choose the market below.`);
      state.prog.phase = run.phase;

      // 3. The start checks that need no answers: VPN / GEO location and ticket status.
      {
        setRow('vpn', 'checking', 'Checking where your connection appears to be…');
        setRow('status', 'checking', 'Reading the status of the ticket…');
        const sc = window.JiraChecker.startChecks ? await window.JiraChecker.startChecks() : null;
        const plan = sc && sc.plan, vpn = sc && sc.vpn;
        state.startInfo = { plan, vpn };
        setRow('status', plan ? (plan.plan.action === 'ask' ? 'problem' : 'passed') : 'confirm', plan ? `${plan.status}. ${plan.plan.message}` : 'Could not read the status of the ticket.');
        setRow('vpn', vpn ? (vpn.status === 'confirmed' ? 'passed' : vpn.status === 'mismatch' ? 'problem' : 'confirm') : 'confirm', vpn ? vpn.message : 'Could not run the VPN check. Confirm the VPN by hand.');
      }

      // 4. Questions the checker cannot settle on its own are asked together, here in
      // the preparatory area, and the check waits for the one "Submit decisions".
      if (run.decisions.length) {
        run.state = 'collecting';
        state.pending = { run, data };
        state.confirmUnresolved = false; state.answerCheck = null;
        state.prog.waiting = true;
        setRow('run', data.ready ? 'waiting' : 'problem', data.ready ? 'Waiting for your decisions — the check has not started.' : `The check cannot run for this ticket: ${data.reason || 'it is not ready to check.'} You can still save your answers.`);
        say(data.ready ? `${run.decisions.length} question${run.decisions.length === 1 ? '' : 's'} need an answer before the check can start.` : `${run.decisions.length} question${run.decisions.length === 1 ? '' : 's'} to answer. The check cannot run for this ticket, but you can save your answers.`);
        return;
      }
      await finishReview(run, data);
    } finally {
      if (state.prog && !state.prog.waiting) state.prog.done = true;
      state.busy = false; loadBtn.disabled = false; queueBtn.disabled = false; state.progress = '';
      render();
    }
  }

  // The start checklist, asked on the page (never in a pop-up that can be blocked).
  function confirmStartEl() {
    const info = state.startInfo || {}, vpn = info.vpn, plan = info.plan;
    const done = ok => { const a = state.startAsk; state.startAsk = null; render(); if (a) a.resolve(ok); };
    const step = state.marketStep;
    const switchNeeded = (vpn && vpn.status === 'mismatch') || (step && step.index > 0 && !(vpn && vpn.status === 'confirmed'));
    if (switchNeeded) {
      // Wrong location: nothing can start. Switch the VPN, then look again (or skip this one).
      const again = async () => {
        if (step && step.ipBefore) {
          step.checking = true; step.ipNote = ''; render();
          try {
            const w = await api('/jira/vpn-wait?from=' + encodeURIComponent(step.ipBefore));
            step.ipNote = w.changed === false
              ? 'Your connection still has the same IP address as before the switch, so the VPN may not have finished switching yet. Wait a moment and check again, or continue if you are sure it is on ' + step.market + '.'
              : '';
            if (w.changed) step.ipBefore = w.ip;
          } catch { step.ipNote = ''; }
          step.checking = false;
        }
        const sc = window.JiraChecker.startChecks ? await window.JiraChecker.startChecks() : null;
        state.startInfo = { plan: sc && sc.plan, vpn: sc && sc.vpn };
        if (sc && sc.vpn) setRow('vpn', sc.vpn.status === 'confirmed' ? 'passed' : sc.vpn.status === 'mismatch' ? 'problem' : 'confirm', sc.vpn.message);
        render();
      };
      return h('section', { class: 'jr-decision', 'aria-labelledby': 'jr-cs-h' },
        h('h3', { id: 'jr-cs-h', text: step ? `Market ${step.index + 1} of ${step.total}: switch your VPN to ${step.market}` : 'Switch your VPN before the check can start' }),
        h('p', { text: step ? `The check is paused. Switch your VPN to ${step.market}, then confirm. ${vpn ? vpn.message : 'The VPN location could not be read.'}` : vpn.message }),
        step && step.checking ? h('p', { text: 'Checking that your connection has changed…' }) : null,
        step && step.ipNote ? h('p', { class: 'jr-note jr-warn', text: step.ipNote }) : null,
        h('div', { class: 'jr-postrow' },
          h('button', { type: 'button', class: 'jr-primary', text: 'I switched it — check the VPN again', onclick: again, disabled: Boolean(step && step.checking) }),
          step && !(vpn && vpn.status === 'mismatch') ? h('button', { type: 'button', text: `My VPN is on ${step.market} — continue`, onclick: () => done(true) }) : null,
          h('button', { type: 'button', text: step ? 'Skip this market' : 'Skip this check', onclick: () => done(false) })));
    }
    return h('section', { class: 'jr-decision', 'aria-labelledby': 'jr-cs-h' },
      h('h3', { id: 'jr-cs-h', text: 'Confirm before the check starts' }),
      h('ul', { class: 'jr-reasons' },
        h('li', { text: vpn ? `VPN: ${vpn.message}${vpn.status === 'confirmed' ? '' : ' — confirm this by hand.'}` : 'VPN: could not be read — confirm it by hand.' }),
        h('li', { text: 'Viewport: the checker sets it itself.' }),
        h('li', { text: 'Figma, content document and Dropbox links on the ticket are present and open — confirm.' })),
      plan ? h('p', { text: `${plan.status}. ${plan.plan.message}` }) : null,
      h('div', { class: 'jr-postrow' },
        h('button', { type: 'button', class: 'jr-primary', text: 'Everything is in place — start the check', onclick: () => done(true) }),
        h('button', { type: 'button', text: 'Do not start', onclick: () => done(false) })));
  }
  function askStart() { return new Promise(resolve => { state.startAsk = { resolve }; render(); }); }

  // The automated check itself. Runs once everything it depends on is settled:
  // straight away when there was nothing to ask, otherwise after "Submit decisions".
  async function finishReview(run, data, marketRun) {
    const key = run.key;
    run.state = 'running';
    if (state.prog) { state.prog.waiting = false; state.prog.done = false; }
    if (data.ready) {
      setRow('run', 'checking', 'Waiting for you to confirm the start checklist…');
      showProgress('Starting the check…');
      const go = await askStart();
      if (!go) setRow('run', 'problem', 'Not started — the start checklist was not confirmed. Nothing was changed.');
      const poll = setInterval(async () => {
        try { const p = (await api(`/jira/review/progress?key=${encodeURIComponent(key)}`)).progress; if (p && !p.done) { showProgress(p.text); setRow('run', 'checking', p.text); } } catch { /* progress is best-effort */ }
      }, 1000);
      const checkedP = go ? nextEvent(['jira:checked', 'jira:checkerror']) : null;
      const started = go ? window.JiraChecker.runCheck({ confirmed: true, market: marketRun && marketRun.market, accumulate: Boolean(marketRun && marketRun.index > 0) }) : false;
      let result = !go ? { name: 'jira:checkerror', detail: { error: 'The check was not started: the start checklist was not confirmed. Nothing was changed.' } }
        : started ? await checkedP : { name: 'jira:checkerror', detail: { error: 'Nothing to check for this ticket.' } };
      clearInterval(poll);
      if (result.name === 'jira:checkerror') {
        setRow('run', 'problem', result.detail.error);
        run.findings = L.buildFindings({ ticket: data, decisions: run.decisions });
        run.findings.unshift({ id: 'automated-check', status: 'unable', title: 'The check could not run', expected: undefined, observed: result.detail.error, evidence: [] });
      } else {
        const c = result.detail.data;
        setRow('run', c.success === false ? 'problem' : 'passed', (c.success === false ? 'The check ran and reported failures' : 'The check ran with no failures') + (c.platformsChecked && c.platformsChecked.length ? ` (${c.platformsChecked.join(' and ')}).` : '.'));
        run.platformsChecked = c.platformsChecked || run.platformsChecked;
        run.commentDraft = c.preview;
        run.findings = L.buildFindings({
          ticket: data, check: c, decisions: run.decisions,
          checkItems: data.checkItems, checkTitle: data.testType ? `Automated check: ${data.testType}` : 'Visual check',
        });
      }
    } else {
      run.findings = L.buildFindings({ ticket: data, decisions: run.decisions });
      run.findings.unshift({ id: 'ticket-ready', status: 'unable', title: 'The ticket could not be checked', observed: data.reason, evidence: [] });
      setRow('run', 'problem', 'The ticket is not ready to check: ' + (data.reason || 'see the findings below.'));
    }
    run.finishedAt = new Date().toISOString();
    run.state = run.decisions.length ? 'awaiting-decision' : 'ready';
    await syncRemarks(run);        // the answers go into the pending comment's Remarks
    run.state = (run.decisions || []).some(x => !x.answer || x.unresolved) ? 'awaiting-decision' : 'ready';
    await persist(run);
    say(`Check complete for ${key}.`);
  }

  // ONE submit for every question: confirm that all are answered (and ask once more
  // about any left unresolved), record them, then start the automated check.
  async function submitDecisions(run, confirmedUnresolved) {
    if (state.busy || !state.pending || state.pending.run !== run) return;
    const verdict = L.checkAllAnswers(run.decisions);
    state.answerCheck = verdict;
    if (!verdict.ok) { state.confirmUnresolved = false; render(); return; }
    if (verdict.unresolved.length && !confirmedUnresolved) { state.confirmUnresolved = true; render(); return; }
    const when = new Date().toISOString();
    for (const d of run.decisions) {
      d.unresolved = d.choice === 'unresolved';
      d.answer = L.answerValue(d.choice, d.text);
      d.answeredBy = state.config.me || 'Reviewer';
      d.answeredAt = when;
      d.recheckedAt = when;       // answered before the check, so the check already reflects it
    }
    const { data } = state.pending;
    state.pending = null; state.confirmUnresolved = false;
    state.busy = true; loadBtn.disabled = true; queueBtn.disabled = true;
    render();
    try {
      await runChecks(run, data);
    } finally {
      if (state.prog) state.prog.done = true;
      state.busy = false; loadBtn.disabled = false; queueBtn.disabled = false; state.progress = '';
      render();
    }
  }

  // The market the person chose: read the ticket again for that market, so the address,
  // the VPN location and the readiness all describe it. Returns the data to check with.
  // Runs the check for every market that was ticked, one after another. Each market has
  // its own run (and its own VPN confirmation). The comment to post is the last market's;
  // the others are listed in its Remarks.
  async function runChecks(run, data) {
    const g = run.decisions.find(d => d.id === 'geo-choice');
    const markets = g && g.answer && !g.unresolved ? g.answer.split(',').map(s => s.trim()).filter(Boolean) : [];
    if (markets.length < 2) { await finishReview(run, await applyMarketChoice(run, data, markets[0])); return; }
    const done = [];
    for (let i = 0; i < markets.length; i++) {
      const m = markets[i];
      say(`Market ${i + 1} of ${markets.length}: ${m}`);
      state.marketStep = { index: i, total: markets.length, market: m, ipBefore: null, ipNote: '', checking: false };
      // The address this connection has now (still on the last market's VPN), to compare after the switch.
      if (i > 0) { try { state.marketStep.ipBefore = (await api('/jira/vpn-ip')).ip || null; } catch { /* best effort */ } }
      const d = await applyMarketChoice(run, data, m);
      await finishReview(run, d, { market: m, index: i });
      done.push({ market: m, findings: run.findings });
      // Still working: no results are shown until every ticked market has been checked.
      if (i < markets.length - 1) { run.state = 'running'; if (state.prog) { state.prog.waiting = false; state.prog.done = false; } render(); }
    }
    state.marketStep = null;
    run.findings = done.flatMap(r => r.findings.map(f => ({ ...f, id: `${f.id}@${r.market}`, title: `[${r.market}] ${f.title}` })));
    run.state = (run.decisions || []).some(x => !x.answer || x.unresolved) ? 'awaiting-decision' : 'ready';
    await syncRemarks(run);
    await persist(run);
    say(`Checks complete for ${run.key}: ${markets.join(', ')}. The comment to post is for ${markets[markets.length - 1]}; one comment covers every market, and the findings are labelled by market.`);
  }

  async function applyMarketChoice(run, data, market) {
    const g = run.decisions.find(d => d.id === 'geo-choice');
    // What the person answered becomes context for reading the ticket (the market choice is separate).
    const answers = run.decisions.filter(d => d.id !== 'geo-choice' && d.answer && !d.unresolved).map(d => ({ question: d.question, answer: d.answer }));
    if (!g && !answers.length) return data;
    if (g && (!g.answer || g.unresolved)) return { ...data, ready: false, reason: 'No market was chosen, so there is nothing to check yet. Press “Recheck ticket” and choose one.' };
    const geo = market || (g ? g.answer : '');
    setRow('refs', 'checking', geo ? `Reading the ticket again for ${geo}${answers.length ? ' with your answers' : ''}…` : 'Reading the ticket again with your answers…');
    showProgress(geo ? `Loading ${run.key} for ${geo}…` : `Reading ${run.key} again with your answers…`); render();
    const loadedP = nextEvent(['jira:loaded', 'jira:loaderror']);
    window.JiraChecker.load(run.key, geo, answers);
    const loaded = await loadedP;
    if (loaded.name === 'jira:loaderror') return { ...data, ready: false, reason: `Could not read ${run.key} again: ${loaded.detail.error}` };
    const fresh = loaded.detail.data;
    state.ticketData = fresh;
    // What the agent made of the answers, and what it read to decide (several markets: kept per market).
    const tag = market || '';
    run.answerNotes = [...(run.answerNotes || []).filter(n => n.market !== tag), ...(fresh.answerNotes || []).map(n => ({ ...n, market: tag }))];
    run.toolTrace = [...(run.toolTrace || []).filter(t => t.market !== tag), ...(fresh.toolTrace || []).map(text => ({ text, market: tag }))];
    const sr = L.scopeRefsRows(fresh);
    setRow('scope', sr.scope.state, sr.scope.detail);
    setRow('refs', sr.refs.state, sr.refs.detail);
    const sc = window.JiraChecker.startChecks ? await window.JiraChecker.startChecks() : null;
    state.startInfo = { plan: sc && sc.plan, vpn: sc && sc.vpn };
    if (sc && sc.plan) setRow('status', sc.plan.plan.action === 'ask' ? 'problem' : 'passed', `${sc.plan.status}. ${sc.plan.plan.message}`);
    if (sc && sc.vpn) setRow('vpn', sc.vpn.status === 'confirmed' ? 'passed' : sc.vpn.status === 'mismatch' ? 'problem' : 'confirm', sc.vpn.message);
    return fresh;
  }

  // The answers go into the pending comment as plain Remarks lines.
  async function syncRemarks(run) {
    if (state.saved || !run.commentDraft) return;
    try {
      const r = await api('/jira/review/remarks', jsonOpts('POST', { key: run.key, notes: L.remarksFromDecisions(run.decisions) }));
      run.commentDraft = r.preview;
    } catch (e) { say(`Could not add the answer to the comment draft: ${e.message}`); }
  }

  async function postComment(run) {
    const gate = L.evaluateGate(run, { saved: state.saved });
    if (!gate.canPost) { say(gate.reasons[0]); return; }
    if (!state.config.postingEnabled) {
      try {
        await api('/jira/review/dry-run', jsonOpts('POST', { key: run.key }));
        run.dryRunAt = new Date().toISOString();
        say('Dry run: the comment was logged to data/jira-reviews/dry-run.log. Nothing was sent to Jira.');
        await persist(run);
      } catch (e) { say(`Dry run failed: ${e.message}`); }
      render();
      return;
    }
    const done = nextEvent(['jira:committed']);
    window.JiraChecker.commit();
    done.then(async ev => {
      run.state = 'posted'; run.postedAt = new Date().toISOString(); run.postedBy = state.config.me || 'Reviewer';
      say(ev.detail.message.split('\n')[0]);
      await persist(run); render();
    });
  }

  // ── saved runs ─────────────────────────────────────────────────────────────
  async function openSaved(key) {
    state.busy = false; state.loadError = ''; searchError.textContent = ''; state.pending = null; state.prog = null;
    try {
      const t = (await api(`/jira/review/runs?key=${encodeURIComponent(key)}`)).ticket;
      if (!t || !t.runs.length) { state.loadError = `No saved result for ${key}.`; render(); return; }
      state.selectedKey = key; state.ticketData = null; state.runs = t.runs;
      showRun(t, t.runs[0]);
      say(`Showing the saved result for ${key}. Nothing was re-run.`);
    } catch (e) { state.loadError = e.message; render(); }
  }

  function showRun(t, r) {
    state.saved = true;
    state.run = { ...r, key: t.key, title: t.title, jiraStatus: t.jiraStatus, phase: r.phase || t.phase, findings: r.findings || [], decisions: r.decisions || [] };
    render();
  }

  function viewRun(id) {
    const r = state.runs.find(x => x.id === id);
    if (!r) return;
    const isLive = state.run && !state.saved && r.id === state.run.id;
    if (isLive) return;
    showRun({ key: state.run.key, title: state.run.title, jiraStatus: state.run.jiraStatus, phase: state.run.phase }, r);
    say('Showing a saved run. Nothing was re-run.');
  }

  // ── entry points ───────────────────────────────────────────────────────────
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    if (state.busy) return;
    const r = L.extractKey(keyInput.value);
    if (r.error) { searchError.textContent = r.error; keyInput.focus(); return; }
    searchError.textContent = '';
    loadReview(r.key);
  });

  queueBtn.addEventListener('click', async () => {
    state.queue.loading = true; state.queue.error = ''; queueBtn.disabled = true; renderList();
    try {
      const q = await api('/jira/review/queue');
      state.queue.tickets = q.tickets; state.queue.loaded = true;
      say(`Loaded ${q.tickets.length} ticket${q.tickets.length === 1 ? '' : 's'} (${q.jql}).`);
    } catch (e) { state.queue.error = e.message; }
    state.queue.loading = false; queueBtn.disabled = false; renderList();
  });

  filterEl.addEventListener('change', renderList);

  async function init() {
    try {
      state.config = { ...state.config, ...(await api('/jira/review/config')) };
    } catch { /* defaults keep posting off */ }
    modeBadge.textContent = state.config.postingEnabled ? 'Posting enabled' : 'Dry run · posting off';
    render();
    refreshRecent();
  }
  init();
})();
