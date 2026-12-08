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
    prog: null,           // the preparatory checks panel: { key, phase, rows, done }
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
      }, h('span', { class: 'jr-key', text: e.key }), h('span', { class: 'jr-title', text: e.title || '' }),
      h('span', { class: 'jr-meta', text: s ? s.summary : 'Not checked yet' })));
    }
  }

  function renderRecent() {
    recentEl.textContent = '';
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
      [hasQuestions ? (waiting ? '● Decision needed' : '✓ Decisions recorded') : '✓ Review ready', hasQuestions && waiting],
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

  function decisionEl(run, d) {
    const wrap = h('section', { class: 'jr-decision', 'aria-labelledby': `jr-d-${d.id}` });
    const status = d.answer ? (d.unresolved ? 'Unresolved' : (d.needsRecheck && !d.recheckedAt ? 'Answered — recheck needed' : 'Answered')) : 'Awaiting your decision';
    wrap.append(h('div', { class: 'jr-decision-title' }, h('h3', { id: `jr-d-${d.id}`, text: d.answer && !d.unresolved ? 'Decision recorded' : 'Decision needed' }), h('span', { class: 'jr-pill', text: status })));
    wrap.append(h('p', { text: d.question }));
    wrap.append(h('details', {}, h('summary', { text: 'Why the checker is asking' }), h('div', { class: 'jr-evidence', text: d.why || '' })));

    const text = h('textarea', { 'aria-label': 'Your own answer', placeholder: 'Enter the link, clarification, or note…', rows: '3' });
    text.value = d.text || '';
    text.disabled = d.choice !== 'custom';
    text.addEventListener('input', () => { d.text = text.value; });
    const radios = [...(d.options || []).map(o => ({ value: o, label: o })), { value: 'custom', label: 'Type my own answer' }];
    const fs = h('fieldset', {}, h('legend', { text: 'Your decision' }));
    const inputs = [];
    for (const o of radios) {
      const input = h('input', { type: 'radio', name: `jr-dec-${d.id}`, value: o.value });
      input.checked = d.choice === o.value;
      input.addEventListener('change', () => { d.choice = o.value; text.disabled = o.value !== 'custom'; if (!text.disabled) text.focus(); });
      inputs.push(input);
      fs.append(h('label', { class: 'jr-radio' }, input, o.label));
      if (o.value === 'custom') fs.append(text);
    }
    const un = h('input', { type: 'radio', name: `jr-dec-${d.id}`, value: 'unresolved' });
    un.checked = d.choice === 'unresolved';
    un.addEventListener('change', () => { d.choice = 'unresolved'; text.disabled = true; });
    fs.append(h('label', { class: 'jr-radio' }, un, 'Leave unresolved for now'));

    const err = h('div', { class: 'jr-error', role: 'alert' });
    const submit = h('button', { type: 'submit', class: 'jr-primary', text: 'Submit decision' });
    const f = h('form', { novalidate: true, onsubmit: ev => { ev.preventDefault(); answerDecision(run, d, err); } },
      fs, h('div', { class: 'jr-postrow' }, submit, h('span', { class: 'jr-meta', text: 'Applies to this check; does not change Jira requirements.' })), err);
    if (state.saved || run.state === 'posted') { for (const el of f.querySelectorAll('input,textarea,button')) el.disabled = true; }
    wrap.append(f);

    if (d.answer) {
      const rec = h('div', { class: 'jr-answer', 'aria-live': 'polite' },
        h('strong', { text: d.unresolved ? 'Left unresolved' : 'Your answer' }), h('div', { class: 'jr-saved', text: d.answer }),
        h('span', { class: 'jr-meta', text: `${d.answeredBy || 'Reviewer'} · ${fmt(d.answeredAt)}` }));
      if (!d.unresolved && d.needsRecheck) {
        rec.append(h('p', {}, d.recheckedAt
          ? `Affected recheck complete (${fmt(d.recheckedAt)}). The result below comes from that rerun; the answer alone does not change it.`
          : 'Answer saved. Recheck the affected check before posting.'));
        if (!d.recheckedAt && !state.saved && run.state !== 'posted') rec.append(h('button', { type: 'button', onclick: () => recheckAffected(run, d), text: 'Recheck affected check' }));
      }
      wrap.append(rec);
    }
    return wrap;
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
        state.runs.length > 1 ? (() => {
          const sel = h('select', { class: 'jr-history', 'aria-label': 'Past runs' }, state.runs.map(r => h('option', { value: r.id, text: `${fmt(r.startedAt)} — ${r.summary || ''}` })));
          sel.value = run.id;
          sel.addEventListener('change', () => viewRun(sel.value));
          return sel;
        })() : null,
        h('button', { type: 'button', class: 'jr-primary', disabled: state.busy, onclick: () => startReview(run.key, { reload: true }), text: 'Recheck ticket' })));
    detailEl.append(top);
    detailEl.append(h('div', { class: 'jr-summary' }, h('span', { class: 'jr-pill', text: phase }), h('span', { class: 'jr-pill', text: run.summary }),
      h('span', { class: 'jr-pill', text: `Review run ${fmt(run.startedAt)}` })));
    if (state.prog && state.prog.key === run.key) detailEl.append(progressPanel());
    else if (state.busy) detailEl.append(h('div', { class: 'jr-progress', role: 'status', text: state.progress || 'Working…' }));
    detailEl.append(workflowStrip(run));
    detailEl.append(h('h3', { text: 'Check results' }));
    if (run.findings.length === 0) detailEl.append(h('p', { text: 'No findings yet.' }));
    run.findings.forEach(f => detailEl.append(findingEl(f)));
    if ((run.decisions || []).length) {
      detailEl.append(h('div', { style: 'height:14px' }));
      run.decisions.forEach(d => detailEl.append(decisionEl(run, d)));
    }
    detailEl.append(commentEl(run));
  }

  function render() {
    renderList();
    renderDetail();
  }

  // ── persistence ────────────────────────────────────────────────────────────
  function runSnapshot(run) {
    return {
      id: run.id, startedAt: run.startedAt, finishedAt: run.finishedAt || null, state: run.state, phase: run.phase, retest: run.retest || false,
      summary: run.summary, outcome: run.outcome, standards: run.standards || [], findings: run.findings, decisions: run.decisions,
      commentDraft: run.commentDraft, platformsChecked: run.platformsChecked || [], postedAt: run.postedAt || null, postedBy: run.postedBy || null,
      dryRunAt: run.dryRunAt || null,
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
    const sum = L.progressSummary(p.rows, { done: p.done, text: state.progress });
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
    state.busy = true; state.saved = false; state.run = null; state.loadError = ''; state.ticketData = null; state.prog = null;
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
    state.busy = true; state.saved = false; state.run = null; state.loadError = ''; if (!reuse) state.ticketData = null;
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
        setRow('standards', flags.length ? 'confirm' : 'passed', flags.length ? flags.join(' ') : `Relevant QA guidance loaded (${standards.length} pages re-read).`);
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
      state.run = run;
      const known = await api(`/jira/review/runs?key=${encodeURIComponent(key)}`).catch(() => ({ ticket: null }));
      state.runs = known.ticket ? known.ticket.runs : [];

      const sr = L.scopeRefsRows(data);
      setRow('scope', sr.scope.state, sr.scope.detail);
      setRow('refs', sr.refs.state, sr.refs.detail);
      const open = run.decisions;
      setRow('questions', open.length ? 'confirm' : 'passed', open.length ? `${open.length} question(s) need an answer: ${open[0].question}` : 'No open questions found on the ticket.');
      state.prog.phase = run.phase;

      // 3. Run the initial check when the ticket is ready.
      if (data.ready) {
        setRow('vpn', 'checking', 'Checking where your connection appears to be…');
        setRow('status', 'checking', 'Reading the status of the ticket…');
        const sc = window.JiraChecker.startChecks ? await window.JiraChecker.startChecks() : null;
        const plan = sc && sc.plan, vpn = sc && sc.vpn;
        setRow('status', plan ? (plan.plan.action === 'ask' ? 'problem' : 'passed') : 'confirm', plan ? `${plan.status}. ${plan.plan.message}` : 'Could not read the status of the ticket.');
        setRow('vpn', vpn ? (vpn.status === 'confirmed' ? 'passed' : vpn.status === 'mismatch' ? 'problem' : 'confirm') : 'confirm', vpn ? vpn.message : 'Could not run the VPN check. Confirm the VPN by hand.');
        setRow('run', 'checking', 'Waiting for you to confirm the start checklist…');
        showProgress('Starting the check…');
        const poll = setInterval(async () => {
          try { const p = (await api(`/jira/review/progress?key=${encodeURIComponent(key)}`)).progress; if (p && !p.done) { showProgress(p.text); setRow('run', 'checking', p.text); } } catch { /* progress is best-effort */ }
        }, 1000);
        const checkedP = nextEvent(['jira:checked', 'jira:checkerror']);
        const started = window.JiraChecker.runCheck();
        let result = started ? await checkedP : { name: 'jira:checkerror', detail: { error: 'Nothing to check for this ticket.' } };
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
      await persist(run);
      say(`Check complete for ${key}.`);
    } finally {
      if (state.prog) state.prog.done = true;
      state.busy = false; loadBtn.disabled = false; queueBtn.disabled = false; state.progress = '';
      render();
    }
  }

  async function answerDecision(run, d, errEl) {
    const problem = L.validateAnswer(d.choice, d.text);
    errEl.textContent = problem || '';
    if (problem) return;
    d.unresolved = d.choice === 'unresolved';
    d.answer = L.answerValue(d.choice, d.text);
    d.answeredBy = state.config.me || 'Reviewer';
    d.answeredAt = new Date().toISOString();
    d.recheckedAt = undefined;     // a new answer needs its own recheck
    await syncRemarks(run);
    run.state = (run.decisions || []).some(x => !x.answer || x.unresolved) ? 'awaiting-decision' : 'ready';
    await persist(run);
    render();
  }

  // The answers go into the pending comment as plain Remarks lines.
  async function syncRemarks(run) {
    if (state.saved || !run.commentDraft) return;
    try {
      const r = await api('/jira/review/remarks', jsonOpts('POST', { key: run.key, notes: L.remarksFromDecisions(run.decisions, 'The reviewer') }));
      run.commentDraft = r.preview;
    } catch (e) { say(`Could not add the answer to the comment draft: ${e.message}`); }
  }

  // Re-run the check; only the findings this answer affects take the new result.
  async function recheckAffected(run, d) {
    if (state.busy) return;
    state.busy = true; if (state.prog) state.prog.done = false; setRow('run', 'checking', 'Rechecking what your answer affects…'); showProgress('Rechecking what your answer affects…'); render();
    try {
      const poll = setInterval(async () => {
        try { const p = (await api(`/jira/review/progress?key=${encodeURIComponent(run.key)}`)).progress; if (p && !p.done) showProgress(p.text); } catch { /* best-effort */ }
      }, 1000);
      const checkedP = nextEvent(['jira:checked', 'jira:checkerror']);
      const started = window.JiraChecker.runCheck();
      const result = started ? await checkedP : { name: 'jira:checkerror', detail: { error: 'Nothing to recheck.' } };
      clearInterval(poll);
      if (result.name === 'jira:checkerror') { say(`The recheck did not run: ${result.detail.error}`); return; }
      const c = result.detail.data;
      const fresh = L.buildFindings({ ticket: state.ticketData, check: c, decisions: run.decisions, checkItems: state.ticketData.checkItems, checkTitle: run.findings.find(f => f.id === 'automated-check')?.title });
      run.findings = L.mergeFindings(run.findings, fresh, d.affectsFindingIds);
      run.commentDraft = c.preview;
      d.recheckedAt = new Date().toISOString();
      await syncRemarks(run);    // the fresh check replaced the pending comment
      await persist(run);
      say('Affected recheck complete.');
    } finally {
      state.busy = false; state.progress = ''; render();
    }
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
    state.busy = false; state.loadError = ''; searchError.textContent = '';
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
