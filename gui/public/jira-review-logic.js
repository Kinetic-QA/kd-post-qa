// JIRA Checker review page — the page's decisions, as plain functions with no
// DOM and no network. The browser loads this file as window.JiraReviewLogic;
// the unit tests load the same file with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JiraReviewLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEY_RE = /\b([A-Za-z][A-Za-z0-9]+-\d+)\b/;
  var STRICT_KEY_RE = /^[A-Z][A-Z0-9]+-\d+$/;

  // A ticket key ("SC-1023", "sc-1023") or any Jira link that contains one.
  function extractKey(input) {
    var text = String(input == null ? '' : input).trim();
    if (!text) return { error: 'Enter a ticket key such as SC-1023, or paste a Jira link.' };
    var m = KEY_RE.exec(text);
    var key = m ? m[1].toUpperCase() : '';
    if (!key || !STRICT_KEY_RE.test(key)) {
      return { error: '"' + text.slice(0, 60) + '" does not contain a ticket key like SC-1023.' };
    }
    // Plain text that is not a key or a link ("hello SC-1") is not accepted.
    var isLink = /^https?:\/\//i.test(text) || /atlassian\.net/i.test(text);
    var isBareKey = STRICT_KEY_RE.test(text.toUpperCase());
    if (!isLink && !isBareKey) {
      return { error: 'Enter just the ticket key (for example SC-1023) or a Jira link.' };
    }
    return { key: key };
  }

  var STATUS_LABEL = { passed: 'Passed', issue: 'Issue found', unable: 'Unable to verify' };

  function summarizeFindings(findings) {
    var n = { issue: 0, unable: 0, passed: 0 };
    (findings || []).forEach(function (f) { if (n[f.status] != null) n[f.status]++; });
    var parts = [];
    if (n.issue) parts.push(n.issue + (n.issue === 1 ? ' issue' : ' issues'));
    if (n.unable) parts.push(n.unable + ' unable to verify');
    if (n.passed) parts.push(n.passed + ' passed');
    return parts.length ? parts.join(' · ') : 'No findings';
  }

  // "attention" when anything is not a clean pass; "passed" when every finding passed.
  function outcomeOf(findings) {
    if (!findings || findings.length === 0) return 'attention';
    return findings.every(function (f) { return f.status === 'passed'; }) ? 'passed' : 'attention';
  }

  // The shown phase: a re-test of a ticket on the live site is a "live re-test".
  function phaseLabel(phase, retest) {
    if (retest && phase === 'post-check') return 'live re-test';
    if (retest && phase === 'pre-check') return 'pre-check re-test';
    return phase === 'post-check' ? 'post-check' : 'pre-check';
  }

  var CRITERIA_LABEL = /to follow/i;

  // Findings for one run. Pass/fail comes from the check; anything the checker
  // could not verify is "Unable to verify". A person's answer never turns a
  // finding into a pass — only a re-run does.
  function buildFindings(input) {
    var ticket = input.ticket || {};
    var check = input.check || null;
    var decisions = input.decisions || [];
    var out = [];

    if (check) {
      var items = (input.checkItems || []).join('; ');
      var bits = [];
      if (typeof check.passed === 'number') bits.push(check.passed + ' passed');
      if (check.failed) bits.push(check.failed + ' failed');
      if (check.skipped) bits.push(check.skipped + ' skipped');
      var observed = bits.join(', ') || (check.automatedSuccess ? 'No failures' : 'The check did not pass');
      if (!check.automatedSuccess && check.errors && check.errors[0]) observed += ' — ' + String(check.errors[0]).slice(0, 220);
      out.push({
        id: 'automated-check',
        status: check.automatedSuccess ? 'passed' : 'issue',
        title: input.checkTitle || 'Automated check',
        expected: items || undefined,
        observed: observed,
        evidence: (check.screenshots || []).map(function (s) { return s.filename; }),
      });
      if (check.retest && check.retest.flagged) {
        check.retest.flagged.forEach(function (issue, i) {
          var fixed = check.retest.fixed && check.retest.fixed[i] === true;
          out.push({
            id: 'retest-' + i,
            status: fixed ? 'passed' : 'issue',
            title: 'Re-test: ' + String(issue).slice(0, 120),
            expected: 'The flagged issue is fixed',
            observed: fixed ? 'Marked as fixed' : 'Not yet marked as fixed',
            evidence: [],
          });
        });
      }
    }

    (ticket.readiness || []).forEach(function (r, i) {
      if (r.level === 'ok') return;
      out.push({
        id: CRITERIA_LABEL.test(r.label) ? 'readiness-criteria' : 'readiness-' + i,
        status: 'unable',
        title: r.label,
        expected: 'Required: ' + r.label,
        observed: 'Current evidence: ' + r.detail,
        evidence: [],
      });
    });

    // Every decision points at findings; make sure those findings exist.
    decisions.forEach(function (d) {
      (d.affectsFindingIds || []).forEach(function (fid) {
        if (out.some(function (f) { return f.id === fid; })) return;
        var title = fid === 'platform-coverage' ? 'Both platforms checked'
          : fid === 'readiness-criteria' ? 'Expected result is complete'
          : fid;
        out.push({
          id: fid,
          status: 'unable',
          title: title,
          expected: 'Required: ' + d.question,
          observed: 'Current evidence: ' + String(d.why || '').split('\n')[0],
          evidence: [],
        });
      });
    });

    return out;
  }

  // After an answer, re-running the check replaces only the findings that
  // answer affects; every other finding keeps its earlier result.
  function mergeFindings(previous, fresh, affectedIds) {
    var affected = {};
    (affectedIds || []).forEach(function (id) { affected[id] = true; });
    var out = previous.map(function (f) {
      if (!affected[f.id]) return f;
      var replacement = fresh.filter(function (n) { return n.id === f.id; })[0];
      return replacement || f;
    });
    fresh.forEach(function (n) {
      if (!out.some(function (f) { return f.id === n.id; })) out.push(n);
    });
    return out;
  }

  // An answer must be one of the options, or a non-blank typed answer, or "leave unresolved".
  function validateAnswer(choice, text) {
    if (!choice) return 'Select an option, or choose "Type my own answer" and enter your answer.';
    if (choice === 'custom' && !String(text || '').trim()) {
      return 'Select an option, or choose "Type my own answer" and enter your answer.';
    }
    return null;
  }

  // All the questions are answered together. Returns what is still missing (by
  // decision id) and which ones the person chose to leave unresolved, so the page
  // can point at each one and ask once more before it starts the check.
  function checkAllAnswers(decisions) {
    var missing = {}, unresolved = [];
    (decisions || []).forEach(function (d) {
      var problem = validateAnswer(d.choice, d.text);
      if (problem) missing[d.id] = problem;
      else if (d.choice === 'unresolved') unresolved.push(d.id);
    });
    return { missing: missing, missingCount: Object.keys(missing).length, unresolved: unresolved, ok: Object.keys(missing).length === 0 };
  }

  function answerValue(choice, text) {
    if (choice === 'unresolved') return 'Clarification still required';
    if (choice === 'custom') return String(text || '').trim();
    return choice;
  }

  // Why posting is not possible yet. Empty list = ready to post.
  function evaluateGate(run, opts) {
    var reasons = [];
    opts = opts || {};
    if (!run) return { canPost: false, reasons: ['Run the check first.'] };
    if (run.state === 'posted') return { canPost: false, reasons: ['This result has already been posted.'] };
    if (opts.saved) return { canPost: false, reasons: ['This is a saved result. Recheck the ticket to post a new comment.'] };
    if (run.state === 'running') return { canPost: false, reasons: ['The check is still running.'] };
    (run.decisions || []).forEach(function (d) {
      var label = String(d.question || '').split('.')[0].slice(0, 90);
      if (!d.answer) reasons.push('Decision needed: ' + label);
      else if (d.unresolved) reasons.push('Left unresolved: ' + label);
      else if (d.needsRecheck && !d.recheckedAt) reasons.push('Recheck the affected check after your answer: ' + label);
    });
    if (!run.commentDraft) reasons.push('There is no comment draft yet.');
    return { canPost: reasons.length === 0, reasons: reasons };
  }

  // Remarks hold ONLY what matters to anyone reading the ticket: a market that
  // was deliberately not checked, in the standard's own words (Standing Rules #31).
  // Answers that merely steered the check are not recorded.
  function remarksFromDecisions(decisions) {
    var out = [];
    (decisions || []).forEach(function (d) {
      if (!d.answer || d.unresolved) return;
      if (d.id === 'market-not-recorded' && d.notCheckedRemark && /^do not check/i.test(String(d.answer))) out.push(d.notCheckedRemark);
    });
    return out;
  }

  function sortRunsNewestFirst(runs) {
    return (runs || []).slice().sort(function (a, b) { return String(b.startedAt).localeCompare(String(a.startedAt)); });
  }

  // ── The preparatory checks panel ────────────────────────────────────────────
  // The rows shown the moment a check starts, in the order they happen. Each row
  // is waiting, checking, passed, confirm (needs a person) or problem.
  var PROGRESS_ROWS = [
    ['load', 'Load ticket details'],
    ['standards', 'Read Confluence standards'],
    ['scope', 'Check brand, GEO and scope'],
    ['refs', 'Check target URL and references'],
    ['vpn', 'Confirm VPN / GEO location'],
    ['status', 'Confirm ticket status'],
    ['run', 'Run the automated check'],
  ];

  function progressRows() {
    return PROGRESS_ROWS.map(function (r) { return { id: r[0], name: r[1], state: 'waiting', detail: 'Not started yet.' }; });
  }

  // Worst level wins: any fail is a problem, any warning needs confirmation.
  function worstOf(items, okDetail) {
    var bad = items.filter(function (i) { return i.level === 'fail'; })[0];
    var warn = items.filter(function (i) { return i.level === 'warn'; })[0];
    if (bad) return { state: 'problem', detail: bad.label + ': ' + bad.detail };
    if (warn) return { state: 'confirm', detail: warn.label + ': ' + warn.detail };
    return { state: 'passed', detail: okDetail };
  }

  // The "brand, GEO and scope" and "target URL and references" rows, read from the
  // readiness checklist the server already built for the ticket.
  function scopeRefsRows(ticket) {
    var items = (ticket && ticket.readiness) || [];
    var pick = function (re) { return items.filter(function (i) { return re.test(i.label); }); };
    var scopeItems = pick(/^(Jira description exists|No unresolved|Brand identified|GEO identified|Ice36 market)/);
    var pages = (ticket && ticket.scopePages) || [];
    if (!pages.length) scopeItems.push({ label: 'Scope', level: 'warn', detail: 'No page or section was named — confirm what should be checked.' });
    var refItems = pick(/(URL available|^Reference available)/);
    // The server read the description AND the comments (the team's own earlier
    // check comments excluded); say so, so the row shows what was actually read.
    var comments = ((ticket && ticket.priorComments) || []).length;
    var read = 'Read the description' + (comments ? ' and ' + comments + ' comment' + (comments === 1 ? '' : 's') : '') + '. ';
    var urls = (ticket && ticket.ticketUrls) || [];
    var refsOk = urls.length
      ? 'Sample link' + (urls.length === 1 ? '' : 's') + ' found on the ticket: ' + urls.slice(0, 3).join(', ') + (urls.length > 3 ? ' (+' + (urls.length - 3) + ' more)' : '')
      : 'Target URL and reference are provided.';
    var scope = worstOf(scopeItems, 'Brand, GEO and scope are specified.');
    scope.detail = read + scope.detail;
    return {
      scope: scope,
      refs: worstOf(refItems, refsOk),
    };
  }

  // The words around the rows: what is being done now, the counts, the footer.
  function progressSummary(rows, opts) {
    opts = opts || {};
    var n = { passed: 0, confirm: 0, problem: 0 };
    rows.forEach(function (r) { if (n[r.state] != null) n[r.state]++; });
    var processed = n.passed + n.confirm + n.problem;
    var parts = [];
    if (n.passed) parts.push(n.passed + ' passed');
    if (n.confirm) parts.push(n.confirm + (n.confirm === 1 ? ' needs confirmation' : ' need confirmation'));
    if (n.problem) parts.push(n.problem + (n.problem === 1 ? ' problem' : ' problems'));
    var checking = rows.filter(function (r) { return r.state === 'checking'; })[0];
    var finished = Boolean(opts.done);
    if (opts.waiting) {
      // The preparatory rows are done; the automated check has not started and
      // will not until every question below is answered and submitted.
      return {
        processed: processed, total: rows.length, percent: rows.length ? Math.round(processed / rows.length * 100) : 0,
        count: processed + ' of ' + rows.length + ' checks processed' + (parts.length ? ' · ' + parts.join(' · ') : ''),
        current: 'Waiting for your decisions — answer the questions below',
        footer: 'Automated check not started · comment not posted',
        needsDecision: false,
      };
    }
    return {
      processed: processed,
      total: rows.length,
      percent: rows.length ? Math.round(processed / rows.length * 100) : 0,
      count: processed + ' of ' + rows.length + ' checks processed' + (parts.length ? ' · ' + parts.join(' · ') : ''),
      current: finished
        ? (n.problem ? 'Done — preparatory checks finished with problems' : n.confirm ? 'Done — preparatory checks finished, confirmation needed' : 'Done — preparatory checks finished')
        : (opts.text || (checking ? checking.detail : 'Starting…')),
      footer: finished ? parts.join(' · ') + (parts.length ? ' · ' : '') + 'comment not posted' : 'Initial check in progress · posting paused',
      needsDecision: finished && n.confirm + n.problem > 0,
    };
  }

  return {
    PROGRESS_ROWS: PROGRESS_ROWS,
    progressRows: progressRows,
    scopeRefsRows: scopeRefsRows,
    progressSummary: progressSummary,
    STATUS_LABEL: STATUS_LABEL,
    extractKey: extractKey,
    summarizeFindings: summarizeFindings,
    outcomeOf: outcomeOf,
    phaseLabel: phaseLabel,
    buildFindings: buildFindings,
    mergeFindings: mergeFindings,
    validateAnswer: validateAnswer,
    checkAllAnswers: checkAllAnswers,
    answerValue: answerValue,
    evaluateGate: evaluateGate,
    remarksFromDecisions: remarksFromDecisions,
    sortRunsNewestFirst: sortRunsNewestFirst,
  };
});
