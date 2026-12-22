const brandSelect = document.getElementById('brand-select');
const deviceSelect = document.getElementById('device-select');
const specChecksEl = document.getElementById('spec-checks');
const specCountEl = document.getElementById('spec-count');
const geoChecksEl = document.getElementById('geo-checks');
const runBtn = document.getElementById('run-btn');
const stopBtn = document.getElementById('stop-btn');
const statusEl = document.getElementById('status');
const outputEl = document.getElementById('output');
const progressCardEl = document.getElementById('progress-card');
const runStepsEl = document.getElementById('run-steps');
const vpnPauseEl = document.getElementById('vpn-pause');
const vpnPauseGeoEl = document.getElementById('vpn-pause-geo');
const continueBtn = document.getElementById('continue-btn');
const resultsCardEl = document.getElementById('results-card');
const statusDetailEl = document.getElementById('status-detail');
const reportLinkEl = document.getElementById('report-link');
const excelLinkEl = document.getElementById('excel-link');
const reviewBtn = document.getElementById('review-btn');
const uploadBtn = document.getElementById('upload-btn');
const reviewCancelBtn = document.getElementById('review-cancel-btn');
const reviewOutputEl = document.getElementById('review-output');
const reviewSummaryEl = document.getElementById('review-summary');
const reviewTableEl = document.getElementById('review-table');
const reviewNoticedEl = document.getElementById('review-noticed');
const reviewNoticedListEl = document.getElementById('review-noticed-list');
const reviewTableBodyEl = document.getElementById('review-table-body');
const uploadOutputEl = document.getElementById('upload-output');
const triageCardEl = document.getElementById('triage-card');
const triageNoteEl = document.getElementById('triage-note');
const triageTableEl = document.getElementById('triage-table');
const triageTableBodyEl = document.getElementById('triage-table-body');

let geosByBrand = {};
// Captured from the 'all-done' SSE event — the run session itself is
// deleted server-side right after that event fires, so this is the only
// place Review/Upload can still get brand/date from afterward.
let lastRunBrand = null;
let lastRunDateStr = null;
// Which exact run finished (its combined workbook name + each GEO's report folder) — sent with the
// upload so it publishes THIS run, not whatever is newest on disk.
let lastRunRef = null;
// The run on screen for GET requests (query strings can't hold an object).
function runPinQuery() {
  return lastRunRef ? { excelReportFile: lastRunRef.excelReportFile, reportFolders: JSON.stringify(lastRunRef.reportFolders ?? {}) } : {};
}

// ── Desktop alerts (real run finished, or combined run paused for a VPN
// switch) ─────────────────────────────────────────────────────────────
// Notification requires a user gesture to request permission (a page
// auto-requesting on load gets silently ignored/blocked by most browsers),
// so this stays button-driven. localhost counts as a secure context, so
// no HTTPS is needed for it to work here.
const notifyToggleBtn = document.getElementById('notify-toggle');
const notifyStatusEl = document.getElementById('notify-status');

function updateNotifyUI() {
  if (!('Notification' in window)) {
    notifyStatusEl.textContent = 'Not supported in this browser';
    notifyToggleBtn.disabled = true;
    return;
  }
  if (Notification.permission === 'granted') {
    notifyToggleBtn.classList.add('notify-on');
    notifyToggleBtn.textContent = '\u{1F514} Alerts On';
    notifyStatusEl.textContent = '';
  } else if (Notification.permission === 'denied') {
    notifyToggleBtn.classList.remove('notify-on');
    notifyToggleBtn.textContent = '\u{1F514} Desktop Alerts';
    notifyStatusEl.textContent = 'Blocked — allow notifications for this site in your browser settings';
  } else {
    notifyToggleBtn.classList.remove('notify-on');
    notifyToggleBtn.textContent = '\u{1F514} Desktop Alerts';
    notifyStatusEl.textContent = '';
  }
}

if ('Notification' in window) {
  notifyToggleBtn.addEventListener('click', () => {
    if (Notification.permission === 'default') {
      Notification.requestPermission().then(updateNotifyUI);
    }
  });
}
updateNotifyUI();

// A short beep plays regardless of notification permission/tab focus, as a
// backup that's audible even before the user has granted the OS-level
// permission — built with the Web Audio API so no sound asset is needed.
function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Some browsers block AudioContext until a user gesture happens
    // somewhere on the page first — fail silently rather than throw into
    // an SSE onmessage handler.
  }
}

function notify(title, body) {
  beep();
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body }); } catch { /* ignore */ }
  }
}

// A plain page reload otherwise always re-renders index.html from scratch,
// which defaults to the Dashboard tab (the only one marked "active" in the
// HTML) — losing whatever tab the user was actually on. Persisting the
// choice in sessionStorage (not localStorage) fixes that on refresh while
// still landing back on Dashboard for a genuinely fresh visit — sessionStorage
// survives an F5 reload of the same tab but is cleared once that tab/browser
// session ends, which is exactly the "refresh stays put, fresh open goes
// home" behavior wanted here. The URL hash is kept in sync too so a
// bookmarked/shared link lands on the right tab as well.
const TAB_STORAGE_KEY = 'qaTestCenter.activeTab';

function activateTab(name) {
  const tabBtn = document.querySelector(`.tab[data-tab="${name}"]`);
  const panel = document.getElementById(`tab-${name}`);
  if (!tabBtn || !panel) return false;
  for (const btn of document.querySelectorAll('.tab')) btn.classList.remove('active');
  for (const p of document.querySelectorAll('.tab-panel')) p.classList.remove('active');
  tabBtn.classList.add('active');
  panel.classList.add('active');
  return true;
}

for (const tabBtn of document.querySelectorAll('.tab')) {
  tabBtn.addEventListener('click', () => {
    const name = tabBtn.dataset.tab;
    activateTab(name);
    try { sessionStorage.setItem(TAB_STORAGE_KEY, name); } catch { /* ignore */ }
    history.replaceState(null, '', `#${name}`);
  });
}

(function restoreActiveTab() {
  const fromHash = location.hash.replace('#', '');
  let saved = null;
  try { saved = sessionStorage.getItem(TAB_STORAGE_KEY); } catch { /* ignore */ }
  activateTab(fromHash) || activateTab(saved) || activateTab('dashboard');
})();

function setStatus(el, text, variant) {
  el.textContent = text;
  el.className = 'status-pill' + (variant ? ` ${variant}` : '');
}

function populateGeoChecks(brand) {
  geoChecksEl.innerHTML = '';
  for (const geo of geosByBrand[brand] ?? []) {
    const label = document.createElement('label');
    label.className = 'geo-check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = geo;
    label.appendChild(input);
    label.append(geo);
    input.addEventListener('change', () => label.classList.toggle('checked', input.checked));
    geoChecksEl.appendChild(label);
  }
}

function selectedGeos() {
  return [...geoChecksEl.querySelectorAll('input:checked')].map(i => i.value);
}

fetch('/meta')
  .then(res => res.json())
  .then(meta => {
    geosByBrand = meta.geosByBrand;

    // STAGING copy: an unmistakable banner + tab title, so it is never confused
    // with the live GUI. Staging posts nothing to Slack, the shared OneDrive folder or Jira.
    if (meta.staging) {
      const banner = document.getElementById('staging-banner');
      banner.hidden = false;
      banner.classList.toggle('staging-banner-jira', Boolean(meta.staging.jiraWrites));
      banner.textContent = meta.staging.jiraWrites
        ? `STAGING — branch ${meta.staging.branch} — JIRA WRITES ARE ON. Slack and the shared OneDrive folder are off.`
        : `STAGING — branch ${meta.staging.branch} — nothing here posts to Slack, the shared OneDrive folder or Jira.`;
      if (meta.staging.simulate) banner.textContent += ` SIMULATING raw key "${meta.staging.simulate}" on AB registration runs.`;
      document.title = `STAGING · ${document.title}`;
    }

    for (const brand of Object.keys(geosByBrand).sort()) {
      const option = document.createElement('option');
      option.value = brand;
      option.textContent = brand;
      brandSelect.appendChild(option);
    }
    populateGeoChecks(brandSelect.value);

    populateSpecChecks(meta.specs);
  });

// Test Cases: a dropdown field (like Brand/Device) whose list has one tick box
// per spec, grouped by tier. Everything starts ticked (the old "All Tests"
// default); untick what you don't want, or Deselect all and tick just the few
// you need. All ticked = the normal full run. The field itself shows a short
// summary ("All tests (28)", "Login, Search", "5 of 28 selected").
const specPickerEl = document.getElementById('spec-picker');
const specPickerBtn = document.getElementById('spec-picker-btn');
const specPanelEl = document.getElementById('spec-panel');
const specSummaryEl = document.getElementById('spec-summary');

function setSpecPanelOpen(open) {
  specPanelEl.hidden = !open;
  specPickerBtn.setAttribute('aria-expanded', String(open));
}

specPickerBtn.addEventListener('click', () => setSpecPanelOpen(specPanelEl.hidden));
document.addEventListener('click', e => {
  if (!specPanelEl.hidden && !specPickerEl.contains(e.target)) setSpecPanelOpen(false);
});
specPickerEl.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !specPanelEl.hidden) {
    setSpecPanelOpen(false);
    specPickerBtn.focus();
  }
});

const SPEC_TIER_TITLES = {
  p1: 'Priority 1',
  p2: 'Priority 2',
  p3: 'Priority 3',
  'v-p1': 'Visual — Priority 1',
  'v-p2': 'Visual — Priority 2',
  'v-p3': 'Visual — Priority 3',
};

function populateSpecChecks(allSpecs) {
  specChecksEl.innerHTML = '';
  // "Select all" is the full run, so there is never an "All Tests" option
  // (an older server sent one as '__all__').
  const specs = allSpecs.filter(s => s.value !== '__all__');
  const tiers = [...new Set(specs.map(s => s.tier))];
  for (const tier of tiers) {
    const group = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'spec-tier-title';
    title.textContent = SPEC_TIER_TITLES[tier] ?? tier;
    group.appendChild(title);
    for (const spec of specs.filter(s => s.tier === tier)) {
      const label = document.createElement('label');
      label.className = 'spec-option';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = spec.value;
      input.checked = true;
      input.dataset.label = spec.label;
      label.appendChild(input);
      label.append(spec.label);
      input.addEventListener('change', updateSpecCount);
      group.appendChild(label);
    }
    specChecksEl.appendChild(group);
  }
  updateSpecCount();
}

function setAllSpecs(checked) {
  for (const input of specChecksEl.querySelectorAll('input[type="checkbox"]')) input.checked = checked;
  updateSpecCount();
}

function updateSpecCount() {
  const total = specChecksEl.querySelectorAll('input[type="checkbox"]').length;
  const picked = [...specChecksEl.querySelectorAll('input:checked')];
  specCountEl.textContent = `${picked.length} of ${total} selected`;
  // Short summary on the closed field: names when only a couple are picked.
  let summary;
  if (picked.length === total) summary = `All ${total} selected`;
  else if (picked.length === 0) summary = 'No tests selected';
  else if (picked.length <= 2) summary = picked.map(i => i.dataset.label).join(', ');
  else summary = `${picked.length} of ${total} selected`;
  specSummaryEl.textContent = summary;
  specPickerBtn.title = picked.length && picked.length < total ? picked.map(i => i.dataset.label).join(', ') : '';
}

function selectedSpecs() {
  return [...specChecksEl.querySelectorAll('input:checked')].map(i => i.value);
}

document.getElementById('spec-select-all').addEventListener('click', () => setAllSpecs(true));
document.getElementById('spec-deselect-all').addEventListener('click', () => setAllSpecs(false));

brandSelect.addEventListener('change', () => populateGeoChecks(brandSelect.value));

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = value;
  return div.innerHTML;
}

// Short date label for the chart's x-axis: "2026-08-20" -> "08-20".
function shortDate(dateStr) {
  return dateStr.slice(5);
}

// Ticks an element's text from whatever it currently shows up/down to a new
// number instead of just replacing it — makes a 30s auto-refresh read as a
// live widget rather than numbers silently jumping between static states.
// Skips the animation loop entirely when the value hasn't changed.
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

function animateNumber(el, to, { duration = 700, decimals = 0, suffix = '' } = {}) {
  const from = Number(el.dataset.value || el.textContent.replace(/[^\d.-]/g, '')) || 0;
  if (from === to) {
    el.textContent = `${to}${suffix}`;
    el.dataset.value = to;
    return;
  }
  el.dataset.value = to;
  el.classList.remove('stat-pulse');
  void el.offsetWidth; // restart the CSS animation if it's already mid-pulse from a fast refresh
  el.classList.add('stat-pulse');
  const start = performance.now();
  function tick(now) {
    const progress = Math.min(1, (now - start) / duration);
    const value = from + (to - from) * easeOutCubic(progress);
    el.textContent = `${value.toFixed(decimals)}${suffix}`;
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// SVG geometry/transform attributes set inline are only CSS-transitionable
// once the browser has actually painted the "before" state — flipping to
// the "after" state in the very same tick collapses the transition, so every
// entrance animation below renders in a hidden/collapsed state first, then
// waits two frames before applying the revealed state that the CSS
// transition animates into.
function nextPaint(fn) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}

const TREND_TITLES = {
  all: 'Pass / Fail / Flaky Trend',
  passed: 'Passed Trend',
  failed: 'Failed Trend',
  flaky: 'Flaky Trend',
};

// Dims the legend swatches that aren't the active filter — the chart's own
// visual echo of which stat tile is selected, alongside the title change.
function updateLegendHighlight(filter) {
  for (const item of document.querySelectorAll('.legend-item')) {
    const isDimmed = filter && filter !== 'all' && item.dataset.series !== filter;
    item.classList.toggle('legend-dim', isDimmed);
  }
}

// One horizontal row per date (most recent on top, matching the "Test Runs
// by Date" list below it) — Passed then Failed then Flaky stacked
// left-to-right by default; a stat tile filter collapses this to a single
// series's bar per row instead. Rounded right end on the last segment
// (bars grow rightward from the date-label baseline), a 1px surface gap
// between segments, and a shared tooltip driven by an invisible full-row
// hit rect.
function renderTrendChart(days, filter) {
  const container = document.getElementById('trend-chart');
  const rows = [...days].slice(0, 14);

  document.getElementById('trend-title').textContent = TREND_TITLES[filter || 'all'];
  updateLegendHighlight(filter);

  if (rows.length === 0) {
    container.innerHTML = '<p class="runs-empty" style="display:block;">Nothing to chart yet.</p>';
    return;
  }

  const activeSeries = filter && filter !== 'all' ? [filter] : ['passed', 'failed', 'flaky'];

  const rowH = 28;
  const barH = 16;
  const leftMargin = 54;
  const rightMargin = 34;
  const W = 380;
  const H = rows.length * rowH + 6;
  const plotW = W - leftMargin - rightMargin;

  const maxTotal = Math.max(1, ...rows.map(d => activeSeries.reduce((sum, k) => sum + d[k], 0)));
  const scale = plotW / maxTotal;
  const GAP = 1;

  let bars = '';
  let axis = '';

  rows.forEach((day, i) => {
    const rowTop = i * rowH + 6;
    const y = rowTop + (rowH - barH) / 2;
    const segments = activeSeries
      .map(key => ({ key, value: day[key], cls: `seg-${key}` }))
      .filter(s => s.value > 0);

    let x = leftMargin;
    let rowShapes = '';
    segments.forEach((seg, idx) => {
      const isLast = idx === segments.length - 1;
      const w = Math.max(2, seg.value * scale) - (isLast ? 0 : GAP);
      if (isLast) {
        const r = Math.min(4, barH / 2, w);
        rowShapes += `<path class="${seg.cls}" d="M${x},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + barH - r} Q${x + w},${y + barH} ${x + w - r},${y + barH} L${x},${y + barH} Z" />`;
      } else {
        rowShapes += `<rect class="${seg.cls}" x="${x}" y="${y}" width="${w}" height="${barH}" />`;
      }
      x += w + GAP;
    });

    const total = activeSeries.reduce((sum, k) => sum + day[k], 0);
    rowShapes += `<text class="bar-total" x="${x + 4}" y="${y + barH / 2 + 3}" text-anchor="start">${total || ''}</text>`;

    // Grows in from the left edge, one row after another — scaleX(0) here,
    // flipped to scaleX(1) post-paint below (see nextPaint), with each row's
    // transition-delay staggered so the chart visibly builds instead of
    // appearing all at once.
    bars += `<g class="bar-row" style="transform-origin:${leftMargin}px 0;transition-delay:${i * 45}ms;">${rowShapes}</g>`;

    bars += `<rect class="bar-hit" data-date="${escapeHtml(day.date)}" data-passed="${day.passed}" data-failed="${day.failed}" data-flaky="${day.flaky}" x="0" y="${rowTop}" width="${W}" height="${rowH}" />`;

    axis += `<text class="bar-axis-label" x="${leftMargin - 8}" y="${y + barH / 2 + 3}" text-anchor="end">${escapeHtml(shortDate(day.date))}</text>`;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;" class="trend-svg" role="img" aria-label="Passed, failed, and flaky test counts by date">
      <line class="baseline" x1="${leftMargin}" y1="0" x2="${leftMargin}" y2="${H}" />
      ${bars}
      ${axis}
    </svg>
    <div id="chart-tooltip" class="chart-tooltip" hidden></div>
  `;

  nextPaint(() => {
    for (const row of container.querySelectorAll('.bar-row')) row.classList.add('bar-row-in');
  });

  const tooltip = document.getElementById('chart-tooltip');
  for (const hit of container.querySelectorAll('.bar-hit')) {
    hit.addEventListener('pointermove', event => {
      tooltip.hidden = false;
      tooltip.innerHTML = `
        <strong>${escapeHtml(hit.dataset.date)}</strong>
        <span class="tt-row"><span class="legend-swatch swatch-passed"></span>Passed <b>${hit.dataset.passed}</b></span>
        <span class="tt-row"><span class="legend-swatch swatch-failed"></span>Failed <b>${hit.dataset.failed}</b></span>
        <span class="tt-row"><span class="legend-swatch swatch-flaky"></span>Flaky <b>${hit.dataset.flaky}</b></span>
      `;
      const wrapRect = container.getBoundingClientRect();
      tooltip.style.left = `${event.clientX - wrapRect.left + 12}px`;
      tooltip.style.top = `${event.clientY - wrapRect.top - 12}px`;
    });
    hit.addEventListener('pointerleave', () => {
      tooltip.hidden = true;
    });
  }
}

// Donut showing the overall Passed/Failed/Flaky split — part-to-whole is
// what a donut is for, so unlike the bars it always shows all three slices;
// an active stat filter dims the other two rather than removing them, so
// the proportion stays visible for context.
//
// Deliberately takes the SAME all-time stats object the top stat tiles use
// — NOT a fresh sum over the trend chart's last-14-days window. Summing
// just those rows produced a total that didn't match the tiles above it
// whenever history ran past 14 days, exactly the confusion this donut needs
// to not repeat.
function renderStatusDonut(stats, filter) {
  const container = document.getElementById('status-donut');
  const totals = { passed: stats.totalPassed, failed: stats.totalFailed, flaky: stats.totalFlaky };
  const grand = totals.passed + totals.failed + totals.flaky;

  if (grand === 0) {
    container.innerHTML = '<p class="runs-empty" style="display:block;">No data yet.</p>';
    return;
  }

  const size = 180;
  const strokeW = 26;
  const r = (size - strokeW) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const gapLen = 3;

  const series = [
    { key: 'passed', value: totals.passed, cls: 'seg-passed' },
    { key: 'failed', value: totals.failed, cls: 'seg-failed' },
    { key: 'flaky', value: totals.flaky, cls: 'seg-flaky' },
  ].filter(s => s.value > 0);

  let offsetAccum = 0;
  let segments = '';
  let idx = 0;
  for (const s of series) {
    const frac = s.value / grand;
    const length = frac * circumference;
    const dash = Math.max(0, length - gapLen);
    const rotation = (offsetAccum / circumference) * 360 - 90;
    const isDimmed = filter && filter !== 'all' && s.key !== filter;
    const pct = Math.round(frac * 1000) / 10;
    // dasharray's gap is the full circumference (not circumference - dash) so
    // it's always long enough to fully hide the dash via dashoffset below,
    // regardless of how large this one segment is.
    segments += `<circle class="donut-seg ${s.cls}${isDimmed ? ' donut-dim' : ''}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke-width="${strokeW}" stroke-dasharray="${dash} ${circumference}" stroke-dashoffset="${dash}" style="transition-delay:${idx * 130}ms;" transform="rotate(${rotation} ${cx} ${cy})"><title>${s.key}: ${s.value} (${pct}%)</title></circle>`;
    offsetAccum += length;
    idx += 1;
  }

  container.innerHTML = `
    <svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img" aria-label="Overall passed, failed, and flaky split">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${strokeW}" />
      ${segments}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" class="donut-total" data-value="0">0</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" class="donut-total-label">tests</text>
    </svg>
  `;

  nextPaint(() => {
    for (const seg of container.querySelectorAll('.donut-seg')) seg.setAttribute('stroke-dashoffset', '0');
    animateNumber(container.querySelector('.donut-total'), grand);
  });
}

function renderRunsTable(entries) {
  const rowsHtml = entries.map(entry => {
    const link = entry.reportUrl
      ? `<a class="view-link" href="${escapeHtml(entry.reportUrl)}" target="_blank">View report</a>`
      : '<span class="none">No report</span>';
    const specsLabel = entry.specs.length > 0 ? escapeHtml(entry.specs.join(', ')) : '—';
    return `
      <tr>
        <td><span class="pill-tag">${escapeHtml(entry.brand)}</span></td>
        <td><span class="pill-tag">${escapeHtml(entry.geo)}</span></td>
        <td class="specs-cell">${specsLabel}</td>
        <td class="count-passed">${entry.passed}</td>
        <td class="count-failed">${entry.failed}</td>
        <td class="count-flaky">${entry.flaky}</td>
        <td>${link}</td>
      </tr>
    `;
  }).join('');

  return `
    <table class="runs-table">
      <thead>
        <tr>
          <th>Brand</th>
          <th>GEO</th>
          <th>Tested</th>
          <th>Passed</th>
          <th>Failed</th>
          <th>Flaky</th>
          <th></th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

// Same day, different timestamp = a separate test session (e.g. SC UK run
// 3 times in one day) — grouped so the day-card can break them out instead
// of silently summing 3 runs' worth of brand/GEO rows into one flat list.
function groupEntriesByRun(entries) {
  const byRun = new Map();
  for (const entry of entries) {
    const key = entry.runTime || 'unknown';
    if (!byRun.has(key)) byRun.set(key, []);
    byRun.get(key).push(entry);
  }
  // Newest run first, matching the day-card's own newest-first ordering.
  return [...byRun.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

function formatRunTime(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return 'Unknown time';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function renderDaysList(days) {
  const listEl = document.getElementById('days-list');
  const emptyEl = document.getElementById('runs-empty');
  listEl.innerHTML = '';

  if (days.length === 0) {
    emptyEl.style.display = 'block';
    return;
  }
  emptyEl.style.display = 'none';

  days.forEach((day, i) => {
    const details = document.createElement('details');
    details.className = 'day-card';
    if (i === 0) details.open = true;

    const runGroups = groupEntriesByRun(day.entries);
    const runBadge = runGroups.length > 1 ? `<span class="run-count-badge">${runGroups.length} runs</span>` : '';

    // A normal day (one test session) stays a flat table exactly as
    // before — the nested per-run breakout only appears once there's
    // actually more than one run to distinguish, so the common case isn't
    // cluttered with an extra collapsed layer.
    const bodyHtml = runGroups.length <= 1
      ? renderRunsTable(day.entries)
      : runGroups.map(([runTime, entries], idx) => {
          const passed = entries.reduce((sum, e) => sum + e.passed, 0);
          const failed = entries.reduce((sum, e) => sum + e.failed, 0);
          const flaky = entries.reduce((sum, e) => sum + e.flaky, 0);
          return `
            <details class="run-subcard"${idx === 0 ? ' open' : ''}>
              <summary class="run-subcard-summary">
                <span class="day-chevron">&#9656;</span>
                <span class="run-time-label">${escapeHtml(formatRunTime(runTime))}</span>
                <span class="day-stats">
                  <span class="count-passed">${passed} passed</span>
                  <span class="count-failed">${failed} failed</span>
                  <span class="count-flaky">${flaky} flaky</span>
                </span>
              </summary>
              <div class="day-body">${renderRunsTable(entries)}</div>
            </details>
          `;
        }).join('');

    details.innerHTML = `
      <summary class="day-summary">
        <span class="day-chevron">&#9656;</span>
        <span class="day-date">${escapeHtml(day.date)}</span>
        ${runBadge}
        <span class="day-stats">
          <span class="count-passed">${day.passed} passed</span>
          <span class="count-failed">${day.failed} failed</span>
          <span class="count-flaky">${day.flaky} flaky</span>
        </span>
      </summary>
      <div class="day-body">${bodyHtml}</div>
    `;
    listEl.appendChild(details);
  });
}

// Plain-language brand status — same three states the health banner above
// uses, so a reader sees one consistent story instead of having to compare
// Passed/Failed/Flaky columns themselves to decide if something's wrong.
const BRAND_STATUS_META = {
  healthy: { icon: '&#9989;', label: 'Healthy' },
  watch: { icon: '&#128064;', label: 'Worth a look' },
  'known-issue': { icon: '&#128295;', label: 'Known issue (script)' },
  issue: { icon: '&#10060;', label: 'Needs attention' },
};

function renderBrandsTable(brands) {
  const tbody = document.getElementById('brands-tbody');
  const emptyEl = document.getElementById('brands-empty');
  tbody.innerHTML = '';

  if (!brands || brands.length === 0) {
    emptyEl.style.display = 'block';
    return;
  }
  emptyEl.style.display = 'none';

  for (const b of brands) {
    const row = document.createElement('tr');
    const geoPills = b.geos.map(g => `<span class="pill-tag">${escapeHtml(g)}</span>`).join('');
    const statusMeta = BRAND_STATUS_META[b.status] || BRAND_STATUS_META.healthy;
    const statusTitle = b.knownIssueNote ? ` title="${escapeHtml(b.knownIssueNote)}"` : '';
    row.innerHTML = `
      <td class="brand-cell">${escapeHtml(b.brand)}</td>
      <td><span class="brand-status brand-status-${b.status}"${statusTitle}>${statusMeta.icon} ${statusMeta.label}</span></td>
      <td><span class="geo-pill-list">${geoPills}</span></td>
      <td>${b.passRatePct}%</td>
      <td class="count-passed">${b.passed}</td>
      <td class="count-failed">${b.failed}</td>
      <td class="count-flaky">${b.flaky}</td>
      <td>${escapeHtml(b.lastRunDate)}</td>
    `;
    tbody.appendChild(row);
  }
}

const FILTER_META = {
  all: { title: 'All Tests', icon: '&#128203;' },
  passed: { title: 'Passed Tests', icon: '&#9989;' },
  failed: { title: 'Failed Tests', icon: '&#10060;' },
  flaky: { title: 'Flaky Tests', icon: '&#128260;' },
};

let allTests = [];
let lastDays = [];
let lastStats = { totalRuns: 0, totalPassed: 0, totalFailed: 0, totalFlaky: 0, totalTests: 0, passRatePct: null, lastRunDate: null };
let activeFilter = null;
let lastDashboardPayload = null;

function renderDrilldown(filter) {
  const card = document.getElementById('drilldown-card');
  const tbody = document.getElementById('drilldown-tbody');
  const emptyEl = document.getElementById('drilldown-empty');
  const meta = FILTER_META[filter];

  document.getElementById('drilldown-title').textContent = meta.title;
  document.getElementById('drilldown-icon').innerHTML = meta.icon;

  const matches = (filter === 'all' ? allTests : allTests.filter(t => t.status === filter))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  tbody.innerHTML = '';
  emptyEl.style.display = matches.length === 0 ? 'block' : 'none';

  for (const t of matches) {
    const link = t.reportUrl
      ? `<a class="view-link" href="${escapeHtml(t.reportUrl)}" target="_blank">View report</a>`
      : '<span class="none">No report</span>';
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${escapeHtml(t.date)}</td>
      <td><span class="pill-tag">${escapeHtml(t.brand)}</span></td>
      <td><span class="pill-tag">${escapeHtml(t.geo)}</span></td>
      <td>${escapeHtml(t.testName || t.spec)}</td>
      <td><span class="status-tag status-${t.status}">${t.status}</span></td>
      <td>${link}</td>
    `;
    tbody.appendChild(row);
  }

  card.hidden = false;
}

function closeDrilldown() {
  activeFilter = null;
  document.getElementById('drilldown-card').hidden = true;
  for (const btn of document.querySelectorAll('.stat-clickable')) btn.classList.remove('active');
  renderTrendChart(lastDays, null);
  renderStatusDonut(lastStats, null);
}

for (const btn of document.querySelectorAll('.stat-clickable')) {
  btn.addEventListener('click', () => {
    const filter = btn.dataset.filter;
    if (activeFilter === filter) {
      closeDrilldown();
      return;
    }
    activeFilter = filter;
    for (const b of document.querySelectorAll('.stat-clickable')) b.classList.toggle('active', b === btn);
    renderDrilldown(filter);
    renderTrendChart(lastDays, filter);
    renderStatusDonut(lastStats, filter);
  });
}

document.getElementById('drilldown-close').addEventListener('click', closeDrilldown);

// Plain-language summary built from each brand's OWN most recent run (the
// same "brands" data the table below renders) — deliberately NOT all-time
// totals, so a failure that was already fixed on a later retest doesn't
// keep alarming a reader forever. Dismiss is only ever offered for the calm
// states; a real "issue" banner must never be dismissable, or someone could
// hide a live product bug and a later visitor would see a false all-clear.
// The dismissal is keyed to the banner's own status+text so it re-appears
// the moment the underlying story actually changes instead of silently
// swallowing whatever comes next.
function readDismissedBannerKey() {
  try { return localStorage.getItem('dashboardDismissedBanner'); } catch { return null; }
}
function writeDismissedBannerKey(key) {
  try { localStorage.setItem('dashboardDismissedBanner', key); } catch { /* private mode etc — dismiss just won't persist */ }
}

function renderHealthBanner(brands) {
  const banner = document.getElementById('health-banner');
  const iconEl = document.getElementById('health-icon');
  const textEl = document.getElementById('health-text');
  const dismissBtn = document.getElementById('health-dismiss');
  const heroCard = document.getElementById('stat-pass-rate-card');
  if (!banner) return;

  banner.classList.remove('health-good', 'health-watch', 'health-issue', 'health-info');
  if (heroCard) heroCard.classList.remove('hero-good', 'hero-watch', 'hero-issue', 'hero-info');

  // A brand marked "known-issue" (see dashboard/known-issues.json — a
  // confirmed script bug, not a real product bug, and only for the exact
  // run date it was confirmed against) is deliberately kept OUT of the
  // alarming "issue" bucket — but it's still called out by name in a calm,
  // informational tone rather than silently disappearing, so nobody
  // mistakes "not alarming" for "nothing happened."
  const issues = (brands || []).filter(b => b.status === 'issue');
  const knownIssues = (brands || []).filter(b => b.status === 'known-issue');
  const watches = (brands || []).filter(b => b.status === 'watch');

  let statusKey, icon, text, dismissible;

  if (!brands || brands.length === 0) {
    statusKey = 'empty';
    banner.classList.add('health-watch');
    if (heroCard) heroCard.classList.add('hero-watch');
    icon = '&#8987;';
    text = 'No test runs yet — run a test to see results here.';
    dismissible = true;
  } else if (issues.length > 0) {
    statusKey = 'issue';
    banner.classList.add('health-issue');
    if (heroCard) heroCard.classList.add('hero-issue');
    icon = '&#10060;';
    const names = issues.map(b => b.brand).join(', ');
    text = issues.length === 1
      ? `${names} has failing tests — see the Brands table below for details.`
      : `${issues.length} brands have failing tests: ${names} — see the Brands table below for details.`;
    dismissible = false;
  } else if (knownIssues.length > 0) {
    statusKey = 'known-issue';
    banner.classList.add('health-info');
    if (heroCard) heroCard.classList.add('hero-info');
    icon = '&#128295;';
    const names = knownIssues.map(b => b.brand).join(', ');
    text = `No product issues — ${names} has a known test-script issue already being fixed (not a real bug).`;
    dismissible = true;
  } else if (watches.length > 0) {
    statusKey = 'watch';
    banner.classList.add('health-watch');
    if (heroCard) heroCard.classList.add('hero-watch');
    icon = '&#128064;';
    const names = watches.map(b => b.brand).join(', ');
    text = `All tests passed. ${names} had some inconsistent (flaky) results worth a look.`;
    dismissible = true;
  } else {
    statusKey = 'good';
    banner.classList.add('health-good');
    if (heroCard) heroCard.classList.add('hero-good');
    icon = '&#9989;';
    text = `All clear — every test passed across ${brands.length} brand${brands.length === 1 ? '' : 's'}.`;
    dismissible = true;
  }

  iconEl.innerHTML = icon;
  textEl.textContent = text;

  const dismissKey = `${statusKey}::${text}`;
  const alreadyDismissed = dismissible && readDismissedBannerKey() === dismissKey;
  banner.hidden = alreadyDismissed;
  if (dismissBtn) {
    dismissBtn.hidden = !dismissible;
    dismissBtn.onclick = () => {
      writeDismissedBannerKey(dismissKey);
      banner.hidden = true;
    };
  }
}

function loadDashboard() {
  fetch('/dashboard')
    .then(res => res.json())
    .then(payload => {
      // The 30s auto-refresh (below) re-fetches even when nothing on disk
      // has changed — most ticks during a long idle stretch. Re-rendering
      // unchanged data was pulsing every stat number and redrawing both
      // charts every 30s for no reason, which read as the whole dashboard
      // "refreshing" on its own. Skipping the render entirely when the
      // payload is byte-for-byte the same as last time keeps the live
      // auto-refresh (a real change during a long combined run still shows
      // up within 30s) without the constant visual churn.
      const raw = JSON.stringify(payload);
      if (raw === lastDashboardPayload) return;
      lastDashboardPayload = raw;

      const { stats, days, tests, brands } = payload;
      animateNumber(document.getElementById('stat-pass-rate'), stats.passRatePct ?? 0, { decimals: 1, suffix: '%' });
      animateNumber(document.getElementById('stat-total-runs'), stats.totalRuns);
      animateNumber(document.getElementById('stat-total-tests'), stats.totalTests);
      animateNumber(document.getElementById('stat-passed'), stats.totalPassed);
      animateNumber(document.getElementById('stat-failed'), stats.totalFailed);
      animateNumber(document.getElementById('stat-flaky'), stats.totalFlaky);
      lastStats = stats;
      renderHealthBanner(brands);

      const noteEl = document.getElementById('last-run-note');
      noteEl.textContent = stats.lastRunDate ? `Last run: ${stats.lastRunDate}` : '';

      allTests = tests;
      lastDays = days;
      if (activeFilter) renderDrilldown(activeFilter);

      renderTrendChart(days, activeFilter);
      renderStatusDonut(stats, activeFilter);
      renderDaysList(days);
      renderBrandsTable(brands);
    });
}

loadDashboard();

// Keeps the Dashboard current while a run (single or combined) is going —
// especially a long multi-GEO combined run, which can take many minutes
// and writes to combined-reports/*.xlsx well after this page's initial
// load. 30s is frequent enough to feel "live" without re-scanning every
// report file on every tick.
setInterval(loadDashboard, 30_000);

// Also refresh the instant the user switches back to the Dashboard tab,
// rather than waiting for the next 30s tick.
document.querySelector('.tab[data-tab="dashboard"]')?.addEventListener('click', loadDashboard);

// ── Run (single GEO or several, back-to-back) ──────────────────────────
// One flow either way: checking exactly one GEO behaves like the old plain
// single-run (starts immediately, no pause); checking several queues them
// with a VPN-switch pause in between and a combined report/workbook at the
// end (see gui/server.ts's '/run' handler).

let runSessionId = null;
let runSteps = [];

function renderRunSteps() {
  const ICONS = { pending: '&#9675;', awaiting: '&#9203;', running: '&#8987;', passed: '&#9989;', failed: '&#10060;' };
  runStepsEl.innerHTML = runSteps.map(s => `
    <span class="multi-step step-${s.status}">
      <span class="step-icon">${ICONS[s.status]}</span> ${escapeHtml(s.geo)}
    </span>
  `).join('');
}

function setRunStepStatus(geo, status) {
  const step = runSteps.find(s => s.geo === geo);
  if (step) step.status = status;
  renderRunSteps();
}

runBtn.addEventListener('click', () => {
  const brand = brandSelect.value;
  const geos = selectedGeos();
  if (geos.length === 0) {
    setStatus(statusEl, 'Pick at least one GEO', 'failed');
    return;
  }
  const specs = selectedSpecs();
  if (specs.length === 0) {
    setStatus(statusEl, 'Pick at least one test case', 'failed');
    return;
  }
  const allSpecsPicked = specs.length === specChecksEl.querySelectorAll('input[type="checkbox"]').length;

  runSessionId = null;
  runSteps = geos.map(geo => ({ geo, status: 'pending' }));
  renderRunSteps();

  runBtn.disabled = true;
  stopBtn.disabled = false;
  setStatus(statusEl, 'Running…', 'running');
  outputEl.textContent = '';
  progressCardEl.hidden = false;
  vpnPauseEl.hidden = true;
  continueBtn.disabled = true;
  resultsCardEl.classList.remove('visible');
  reportLinkEl.textContent = '';
  excelLinkEl.textContent = '';
  reviewBtn.hidden = true;
  resetReviewPanel();
  resetTriage();
  uploadOutputEl.hidden = true;
  earlierRunsCardEl.hidden = true;
  lastRunBrand = null;
  lastRunDateStr = null;
  lastRunRef = null;

  const params = new URLSearchParams({
    brand,
    geos: geos.join(','),
    device: deviceSelect.value,
    // '__all__' keeps a full run identical to before (whole tier folders).
    spec: allSpecsPicked ? '__all__' : specs.join(','),
  });

  let source = new EventSource(`/run?${params.toString()}`);
  // A dropped SSE stream (VPN switch resetting the network adapter, wifi
  // blip, laptop sleep/wake) used to be treated as the run failing outright.
  // The run itself keeps going server-side for a grace period (see
  // server.ts's DISCONNECT_GRACE_MS) — reconnect to it via /run/:id/resume
  // a few times before actually giving up.
  const MAX_RECONNECT_ATTEMPTS = 6;
  const RECONNECT_DELAY_MS = 2000;
  let reconnectAttempts = 0;

  function endRun(label, variant) {
    setStatus(statusEl, label, variant);
    setStatus(statusDetailEl, label, variant);
    resultsCardEl.classList.add('visible');
    runBtn.disabled = false;
    stopBtn.disabled = true;
    vpnPauseEl.hidden = true;
    continueBtn.disabled = true;
    source.close();
    loadDashboard();
  }

  function handleMessage(event) {
    // Any real message means the connection is healthy again — reset the
    // retry counter so a later, unrelated blip gets its own full grace
    // window instead of inheriting an already-exhausted count.
    reconnectAttempts = 0;
    const data = JSON.parse(event.data);

    if (data.type === 'session' || data.type === 'resumed') {
      runSessionId = data.sessionId;
      return;
    }

    if (data.type === 'awaiting-vpn') {
      setRunStepStatus(data.geo, 'awaiting');
      vpnPauseGeoEl.textContent = data.geo;
      vpnPauseEl.hidden = false;
      // Only enabled during an actual pause — greyed out the instant a GEO
      // is running (see 'geo-start' below) so there's nothing to misclick
      // while a test is mid-run.
      continueBtn.disabled = false;
      setStatus(statusEl, `Waiting for VPN switch to ${data.geo}…`, 'running');
      notify('Switch VPN now', `Switch your VPN to ${data.geo} (step ${data.step} of ${data.total}), then click Continue.`);
      return;
    }

    if (data.type === 'verifying-vpn') {
      // Fires right after Continue is clicked, before the next GEO actually
      // starts — the server briefly polls for the outbound IP to actually
      // change before launching, so a click that lands before the VPN
      // finishes switching doesn't send the test out on the old connection.
      // See server.ts's confirmVpnSwitched.
      setStatus(statusEl, `Confirming VPN switch to ${data.geo}…`, 'running');
      return;
    }

    if (data.type === 'geo-start') {
      vpnPauseEl.hidden = true;
      continueBtn.disabled = true;
      setRunStepStatus(data.geo, 'running');
      setStatus(statusEl, `Running ${data.geo}…`, 'running');
      return;
    }

    if (data.type === 'log') {
      outputEl.textContent += data.text;
      outputEl.scrollTop = outputEl.scrollHeight;
      return;
    }

    if (data.type === 'geo-done') {
      setRunStepStatus(data.geo, data.exitCode === 0 ? 'passed' : 'failed');
      return;
    }

    if (data.type === 'stopped') {
      endRun('Stopped', 'failed');
      notify('Test run stopped', 'The run was stopped.');
      return;
    }

    if (data.type === 'all-done') {
      const allPassed = runSteps.every(s => s.status === 'passed');
      const label = allPassed ? 'Passed' : 'Completed with failures';
      endRun(label, allPassed ? 'passed' : 'failed');
      notify('Test run finished', `${runSteps.map(s => s.geo).join(', ')} — ${label}`);

      lastRunBrand = data.brand ?? null;
      lastRunDateStr = data.dateStr ?? null;
      lastRunRef = data.excelReportFile ? { excelReportFile: data.excelReportFile, reportFolders: data.reportFolders ?? {} } : null;
      // Upload only ever appears after a completed Review (see reviewBtn's
      // own handler) — Review is the only button shown right after a run.
      resetReviewPanel();
      uploadOutputEl.hidden = true;
      uploadOutputEl.textContent = '';
      uploadOutputEl.classList.remove('error');
      const canReview = Boolean(lastRunBrand && lastRunDateStr);
      reviewBtn.hidden = !canReview;
      reviewBtn.disabled = false;
      reviewBtn.textContent = 'Review';
      if (canReview) loadTriage();

      // One Playwright report per country (no merged report since 2026-12-09).
      const reportUrls = Array.isArray(data.reportUrls) ? data.reportUrls : [];
      if (reportUrls.length > 0) {
        reportUrls.forEach(({ geo, url }, i) => {
          if (i > 0) reportLinkEl.appendChild(document.createTextNode(' · '));
          const a = document.createElement('a');
          a.href = url;
          a.target = '_blank';
          a.textContent = reportUrls.length > 1 ? `View ${geo} report` : 'View report';
          reportLinkEl.appendChild(a);
        });
      } else {
        reportLinkEl.innerHTML = '<span class="none">No report found.</span>';
      }

      if (data.excelUrl) {
        const a = document.createElement('a');
        a.href = data.excelUrl;
        a.textContent = 'Download Excel report';
        excelLinkEl.appendChild(a);
      } else {
        excelLinkEl.innerHTML = '<span class="none">No Excel report found.</span>';
      }
    }
  }

  function attachSource(es) {
    es.onmessage = handleMessage;
    es.onerror = handleError;
  }

  function handleError() {
    source.close();

    // No session yet (dropped before the very first 'session' message) —
    // nothing to resume, so this is a real failure.
    if (!runSessionId) {
      endRun('Connection lost', 'failed');
      return;
    }

    reconnectAttempts += 1;
    if (reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
      endRun('Connection lost', 'failed');
      return;
    }

    setStatus(statusEl, `Reconnecting… (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`, 'running');
    setTimeout(() => {
      source = new EventSource(`/run/${runSessionId}/resume`);
      attachSource(source);
    }, RECONNECT_DELAY_MS);
  }

  attachSource(source);
});

continueBtn.addEventListener('click', () => {
  if (!runSessionId) return;
  // Stays disabled on success — the upcoming 'geo-start' SSE message is
  // what re-enables the pause banner's flow for the GEO after next, not
  // this fetch resolving. Only re-enable here if the request itself
  // failed, so a genuine network hiccup doesn't strand the button off.
  continueBtn.disabled = true;
  fetch(`/run/${runSessionId}/continue`, { method: 'POST' })
    .then(res => { if (!res.ok) continueBtn.disabled = false; })
    .catch(() => { continueBtn.disabled = false; });
});

stopBtn.addEventListener('click', () => {
  stopBtn.disabled = true;
  if (!runSessionId) return;
  fetch(`/run/${runSessionId}/stop`, { method: 'POST' }).catch(() => {});
});

// Upload and Cancel only ever exist inside the Review output —
// there's nothing to upload until Review has actually run, and Cancel backs
// all the way out of that decision, not just this one panel.
function resetReviewPanel() {
  reviewOutputEl.hidden = true;
  reviewOutputEl.classList.remove('error');
  reviewSummaryEl.textContent = '';
  reviewTableEl.hidden = true;
  reviewTableBodyEl.innerHTML = '';
  resetNoticed();
}

// ── Triage table ─────────────────────────────────────────────────────────
// One row per FINDING — a failing test in one GEO, however many platforms it
// failed on — straight from Playwright's results (no AI), so it fills in the
// moment a run finishes. "What happened" starts as a plain-English restatement
// of the error (raw text tucked behind "Technical details"); Review then
// swaps in the AI's own one-line summary and fills the verdict. The Outcome
// cell lets a person record what they decided, saved server-side so it
// survives a reload. Rows are keyed by the server's own finding id.
const triageRows = new Map();

function resetTriage() {
  triageRows.clear();
  triageTableBodyEl.innerHTML = '';
  triageTableEl.hidden = true;
  triageNoteEl.textContent = '';
  triageCardEl.classList.remove('visible');
}

const OUTCOME_LABELS = {
  script_issue: 'Script problem',
  ignored: 'Not an issue',
  ticket_created: 'JIRA ticket created',
};

function triageLinkButton(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'triage-link';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function renderTriageOutcome(row) {
  const { finding, outcomeTd } = row;
  outcomeTd.textContent = '';
  const saved = finding.saved;

  if (!saved) {
    // The main action only appears once Review has said something about this
    // row. The person still decides (the AI verdict is a guess); there's just
    // nothing to base a ticket on before it.
    if (row.reviewed) {
      const create = document.createElement('button');
      create.type = 'button';
      create.className = 'action-btn action-btn-primary triage-create-btn';
      create.textContent = 'Create JIRA ticket';
      create.addEventListener('click', () => openJiraModal(row));
      outcomeTd.appendChild(create);
    }
    const quiet = document.createElement('div');
    quiet.className = 'triage-quiet';
    quiet.append(
      triageLinkButton('Script problem', () => saveTriageOutcome(row, 'script_issue')),
      ' · ',
      triageLinkButton('Not an issue', () => saveTriageOutcome(row, 'ignored')),
    );
    outcomeTd.appendChild(quiet);
    return;
  }

  const done = document.createElement('div');
  done.className = `triage-outcome-done triage-outcome-${saved.outcome}`;
  if (saved.outcome === 'ticket_created' && saved.ticketUrl) {
    const a = document.createElement('a');
    a.href = saved.ticketUrl;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = saved.ticketKey ?? OUTCOME_LABELS[saved.outcome];
    done.append(`${OUTCOME_LABELS[saved.outcome]}: `, a);
  } else {
    done.textContent = OUTCOME_LABELS[saved.outcome] ?? saved.outcome;
  }
  outcomeTd.appendChild(done);
  // A real ticket can't be undone from here — the server refuses it too.
  if (saved.outcome !== 'ticket_created') {
    const quiet = document.createElement('div');
    quiet.className = 'triage-quiet';
    quiet.appendChild(triageLinkButton('Undo', () => saveTriageOutcome(row, 'clear')));
    outcomeTd.appendChild(quiet);
  }
}

async function saveTriageOutcome(row, outcome) {
  const buttons = row.outcomeTd.querySelectorAll('button');
  buttons.forEach(b => { b.disabled = true; });
  const showError = text => {
    const err = document.createElement('div');
    err.className = 'triage-outcome-error';
    err.textContent = text;
    row.outcomeTd.appendChild(err);
  };
  try {
    const res = await fetch('/triage-outcome', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand: lastRunBrand, dateStr: lastRunDateStr, ...(lastRunRef ?? {}), geo: row.finding.geo, title: row.finding.title, outcome }),
    });
    const data = await res.json();
    // On a 409 the server sends back what is really saved (a ticket already
    // exists) — show that, not what was clicked.
    if (res.ok || data.saved) row.finding.saved = data.saved;
    (row.render ?? renderTriageOutcome)(row);
    if (!res.ok) showError(data.error ?? 'Could not save. Please try again.');
  } catch (e) {
    buttons.forEach(b => { b.disabled = false; });
    showError('Could not reach the QA Test Center. Check that it is still running, then try again.');
  }
}

// ── "Also noticed" (inside the Review output) ───────────────────────────
// Things a test saw on the page without failing — for now, raw content keys
// like "content.alberta_comment" (helpers/common.ts noteRawContentKeys). Not in
// the Triage table: it is a side note to the functional result, but it can
// still become a Jira ticket through the same popup. Rows reuse the Triage
// outcome plumbing (saveTriageOutcome) via row.render.
const noticedRows = new Map();

function resetNoticed() {
  noticedRows.clear();
  reviewNoticedListEl.textContent = '';
  reviewNoticedEl.hidden = true;
}

function renderNoticedOutcome(row) {
  const { finding, outcomeTd } = row;
  outcomeTd.textContent = '';
  const saved = finding.saved;
  if (!saved) {
    const create = document.createElement('button');
    create.type = 'button';
    create.className = 'action-btn action-btn-primary';
    create.textContent = 'Create JIRA ticket';
    create.addEventListener('click', () => openJiraModal(row));
    const quiet = document.createElement('span');
    quiet.className = 'triage-quiet';
    quiet.appendChild(triageLinkButton('Not an issue', () => saveTriageOutcome(row, 'ignored')));
    outcomeTd.append(create, quiet);
    return;
  }
  const done = document.createElement('span');
  done.className = `triage-outcome-done triage-outcome-${saved.outcome}`;
  if (saved.outcome === 'ticket_created' && saved.ticketUrl) {
    const a = document.createElement('a');
    a.href = saved.ticketUrl;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = saved.ticketKey ?? OUTCOME_LABELS[saved.outcome];
    done.append(`${OUTCOME_LABELS[saved.outcome]}: `, a);
  } else {
    done.textContent = OUTCOME_LABELS[saved.outcome] ?? saved.outcome;
  }
  outcomeTd.appendChild(done);
  if (saved.outcome !== 'ticket_created') {
    const quiet = document.createElement('span');
    quiet.className = 'triage-quiet';
    quiet.appendChild(triageLinkButton('Undo', () => saveTriageOutcome(row, 'clear')));
    outcomeTd.appendChild(quiet);
  }
}

// The Jira popup creates the ticket; this puts its link on the matching row.
function markNoticedTicket(finding, ticket) {
  const row = finding && noticedRows.get(finding.id);
  if (!row) return;
  row.finding.saved = { outcome: 'ticket_created', ticketKey: ticket.key, ticketUrl: ticket.url };
  renderNoticedOutcome(row);
}

function renderNoticed(items) {
  resetNoticed();
  if (!items.length) return;
  for (const finding of items) {
    const text = (finding.title.match(/"([^"]+)"/) ?? [])[1] ?? finding.title;
    const item = document.createElement('div');
    item.className = 'noticed-item';

    const head = document.createElement('div');
    head.className = 'noticed-head';
    const where = document.createElement('strong');
    where.textContent = finding.geo;
    head.appendChild(where);
    if (finding.environment === 'QA' || finding.environment === 'Live') {
      const chip = document.createElement('span');
      chip.className = `env-chip env-${finding.environment.toLowerCase()}`;
      chip.textContent = finding.environment;
      head.append(' ', chip);
    }
    head.append(` · ${finding.platforms.join(', ')}`);

    const plainEl = document.createElement('p');
    plainEl.className = 'noticed-plain';
    const code = document.createElement('code');
    code.textContent = text;
    plainEl.append('The page showed ', code, ' where real wording should be. The check itself passed — this is a content gap, not a broken flow.');

    const seen = document.createElement('p');
    seen.className = 'noticed-seen';
    seen.textContent = finding.noticedDuring ? `Seen ${finding.noticedDuring}.` : '';

    const shots = document.createElement('div');
    shots.className = 'noticed-shots';
    for (const platform of finding.platforms) {
      const src = `/triage-evidence?${new URLSearchParams({ brand: lastRunBrand, dateStr: lastRunDateStr, ...runPinQuery(), geo: finding.geo, title: finding.title, platform }).toString()}`;
      const a = document.createElement('a');
      a.href = src;
      a.target = '_blank';
      a.rel = 'noopener';
      const img = document.createElement('img');
      img.src = src;
      img.alt = `${platform} screenshot with the text outlined in red`;
      img.loading = 'lazy';
      a.appendChild(img);
      shots.appendChild(a);
    }

    const outcomeTd = document.createElement('div');
    outcomeTd.className = 'noticed-actions';
    item.append(head, plainEl, seen, shots, outcomeTd);
    reviewNoticedListEl.appendChild(item);

    const row = { finding, plainEl, outcomeTd, reviewed: true, render: renderNoticedOutcome };
    noticedRows.set(finding.id, row);
    renderNoticedOutcome(row);
  }
  reviewNoticedEl.hidden = false;
}

async function loadTriage() {
  resetTriage();
  triageCardEl.classList.add('visible');
  triageNoteEl.textContent = 'Loading results…';
  try {
    const res = await fetch('/triage-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand: lastRunBrand, dateStr: lastRunDateStr, ...(lastRunRef ?? {}) }),
    });
    const data = await res.json();
    if (!res.ok) {
      triageNoteEl.textContent = data.error ?? 'Could not load the results for this run.';
      return;
    }
    if (data.total === 0) {
      triageNoteEl.textContent = 'No test results were found for this run.';
      return;
    }
    if (data.findings.length === 0) {
      triageNoteEl.textContent = `All ${data.total} checks passed or were skipped — nothing to triage.`;
      return;
    }
    const n = data.findings.length;
    triageNoteEl.textContent = `${n} problem${n === 1 ? '' : 's'} found. Click Review to see which look like real site issues.`;
    const frag = document.createDocumentFragment();
    for (const finding of data.findings) {
      const tr = document.createElement('tr');
      const cell = text => {
        const td = document.createElement('td');
        td.textContent = text ?? '';
        tr.appendChild(td);
        return td;
      };

      const geoTd = cell(finding.geo);
      if (finding.environment === 'QA' || finding.environment === 'Live') {
        const chip = document.createElement('span');
        chip.className = `env-chip env-${finding.environment.toLowerCase()}`;
        chip.textContent = finding.environment;
        chip.title = finding.environment === 'QA' ? 'Found on the QA (pre-release test) site' : 'Found on the live site';
        geoTd.append(' ', chip);
      }
      const platformLine = document.createElement('div');
      platformLine.className = 'triage-platforms';
      platformLine.textContent = finding.platforms.join(', ');
      geoTd.appendChild(platformLine);
      cell(finding.title);
      cell(finding.status === 'failed' ? 'Failed' : 'Flaky')
        .classList.add(finding.status === 'failed' ? 'has-failures' : 'triage-flaky');

      const whatTd = cell('');
      const plainEl = document.createElement('div');
      plainEl.className = 'triage-plain';
      plainEl.textContent = finding.plainError;
      whatTd.appendChild(plainEl);
      if (finding.errorMessage) {
        const details = document.createElement('details');
        details.className = 'triage-tech';
        const summary = document.createElement('summary');
        summary.textContent = 'Technical details';
        const pre = document.createElement('pre');
        pre.textContent = `${finding.errorMessage}${finding.errorLocation ? `\n(${finding.errorLocation})` : ''}`;
        details.append(summary, pre);
        whatTd.appendChild(details);
      }

      const reviewTd = cell('Not reviewed yet');
      reviewTd.classList.add('triage-pending');
      const outcomeTd = cell('');
      const row = { finding, reviewTd, outcomeTd, plainEl };
      triageRows.set(finding.id, row);
      renderTriageOutcome(row);
      frag.appendChild(tr);
    }
    triageTableBodyEl.appendChild(frag);
    triageTableEl.hidden = false;
  } catch (e) {
    triageNoteEl.textContent = 'Could not reach the QA Test Center. Check that it is still running, then try again.';
  }
}

function fillTriageVerdicts(items) {
  for (const f of items) {
    const row = triageRows.get(f.id);
    if (!row) continue;
    // The AI's own one-line summary reads better than the generic restatement.
    if (f.plainSummary) row.plainEl.textContent = f.plainSummary;
    // What the run's recorded activity, earlier results and a live re-check
    // showed — plain facts under the sentence, replaced on every Review.
    const oldFacts = row.plainEl.parentElement?.querySelector('.triage-facts');
    if (oldFacts) oldFacts.remove();
    if (Array.isArray(f.facts) && f.facts.length > 0) {
      const factsEl = document.createElement('div');
      factsEl.className = 'triage-facts';
      const heading = document.createElement('div');
      heading.className = 'triage-facts-title';
      heading.textContent = 'What the evidence shows';
      const list = document.createElement('ul');
      for (const line of f.facts) {
        const li = document.createElement('li');
        li.textContent = line;
        list.appendChild(li);
      }
      factsEl.append(heading, list);
      row.plainEl.after(factsEl);
    }
    const td = row.reviewTd;
    td.className = '';
    td.textContent = '';
    const badge = document.createElement('span');
    const classification = f.classification ?? 'unclear';
    badge.className = `classification-badge classification-${classification}`;
    badge.textContent = classification === 'likely_site_issue' ? 'Likely site issue'
      : classification === 'likely_script_issue' ? 'Likely script issue'
      : classification === 'blocked' ? 'Blocked'
      : classification === 'unreviewed' ? 'Not classified'
      : 'Unclear';
    td.appendChild(badge);
    if (f.reasoning) {
      const reasoning = document.createElement('div');
      reasoning.className = 'review-reasoning';
      reasoning.textContent = f.reasoning;
      td.appendChild(reasoning);
    }
    row.reviewed = true;
    renderTriageOutcome(row);
  }
}

// ── Create JIRA ticket popup ─────────────────────────────────────────────
// PROOF OF CONCEPT: opens a Jira-style create screen pre-filled by the AI
// from the failure + the QKB Confluence standards, one ticket per Triage row.
// "Create" is a DRY RUN — it validates the draft and shows the exact payload
// that would be sent, but nothing is written to Jira (Jira writes need
// explicit per-action approval; real creation is a later, separate step).
const jiraModalEl = document.getElementById('jira-modal');
const jiraLoadingEl = document.getElementById('jira-modal-loading');
const jiraErrorEl = document.getElementById('jira-modal-error');
const jiraFormEl = document.getElementById('jira-modal-form');
const jiraSpaceEl = document.getElementById('jira-space');
const jiraWorktypeEl = document.getElementById('jira-worktype');
const jiraEnvEl = document.getElementById('jira-env');
const jiraFlagsEl = document.getElementById('jira-flags');
const jiraSummaryEl = document.getElementById('jira-summary');
const jiraSectionsEl = document.getElementById('jira-sections');
const jiraEvidenceEl = document.getElementById('jira-evidence');
const jiraPriorityEl = document.getElementById('jira-priority');
const jiraAssigneeEl = document.getElementById('jira-assignee');
const jiraFixVersionEl = document.getElementById('jira-fixversion');
const jiraSiteVerEl = document.getElementById('jira-sitever');
const jiraAffectsEl = document.getElementById('jira-affects');
const jiraLabelsEl = document.getElementById('jira-labels');
const jiraDryRunEl = document.getElementById('jira-dryrun-output');
const jiraCreateBtn = document.getElementById('jira-create-btn');
const jiraCheckBtn = document.getElementById('jira-draft-check-btn');
const jiraAssigneeQEl = document.getElementById('jira-assignee-q');
const jiraAssigneeFindEl = document.getElementById('jira-assignee-find');
const jiraConfirmEl = document.getElementById('jira-confirm');
const jiraConfirmTextEl = document.getElementById('jira-confirm-text');
const jiraConfirmYesBtn = document.getElementById('jira-confirm-yes');
const jiraConfirmBackBtn = document.getElementById('jira-confirm-back');
const jiraResultEl = document.getElementById('jira-result');

// The Bug Ticket Standard's Description order and labels.
const JIRA_SECTIONS = [
  ['summaryOfBug', 'Summary of Bug'],
  ['affectedGeo', 'Affected GEO'],
  ['affectedPlatform', 'Affected Platform'],
  ['affectedPages', 'Affected Pages'],
  ['environment', 'Environment'],
  ['stepsToReplicate', 'Steps to Replicate'],
  ['actualResult', 'Actual Result'],
  ['expectedResult', 'Expected Result'],
  ['impactNotes', 'Impact/Notes'],
  ['ccQaTeam', 'CC'],
];

let jiraDraft = null;
let jiraRowFinding = null;   // the Triage finding this popup was opened for
let jiraCreated = null;      // set once a ticket has really been created from this popup
let jiraLabels = [];
const jiraSectionInputs = {};

function closeJiraModal() {
  jiraModalEl.hidden = true;
  jiraConfirmEl.hidden = true;
  jiraDraft = null;
  jiraRowFinding = null;
  jiraCreated = null;
  document.body.classList.remove('modal-open');
}

function jiraOption(value, label, selected) {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = label;
  o.selected = Boolean(selected);
  return o;
}

async function openJiraModal(row) {
  jiraDraft = null;
  jiraRowFinding = row.finding;
  jiraCreated = null;
  jiraConfirmEl.hidden = true;
  jiraResultEl.hidden = true;
  jiraResultEl.textContent = '';
  jiraLoadingEl.hidden = false;
  jiraErrorEl.hidden = true;
  jiraErrorEl.textContent = '';
  jiraFormEl.hidden = true;
  jiraDryRunEl.hidden = true;
  jiraDryRunEl.textContent = '';
  jiraCreateBtn.disabled = true;
  jiraCheckBtn.disabled = true;
  jiraModalEl.hidden = false;
  document.body.classList.add('modal-open');

  try {
    const res = await fetch('/jira-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand: lastRunBrand, dateStr: lastRunDateStr, ...(lastRunRef ?? {}), geo: row.finding.geo, title: row.finding.title, whatHappened: row.plainEl ? row.plainEl.textContent : '' }),
    });
    const data = await res.json();
    jiraLoadingEl.hidden = true;
    if (!res.ok) {
      jiraErrorEl.textContent = data.error ?? 'Could not write the ticket draft. Please try again.';
      jiraErrorEl.hidden = false;
      return;
    }
    renderJiraDraft(data);
  } catch (e) {
    jiraLoadingEl.hidden = true;
    jiraErrorEl.textContent = 'Could not reach the QA Test Center. Check that it is still running, then try again.';
    jiraErrorEl.hidden = false;
  }
}

function renderJiraDraft(d) {
  jiraDraft = d;
  jiraSpaceEl.textContent = `${d.project.key} — ${d.project.name}`;
  jiraWorktypeEl.textContent = d.issueType;
  jiraEnvEl.textContent = d.environment;

  // Things to read before creating: standard/Jira problems (flags) and what
  // the AI inferred rather than saw (needsHumanCheck).
  jiraFlagsEl.textContent = '';
  const addList = (heading, items, cls) => {
    if (!items.length) return;
    const h = document.createElement('strong');
    h.textContent = heading;
    const ul = document.createElement('ul');
    for (const text of items) {
      const li = document.createElement('li');
      li.textContent = text;
      ul.appendChild(li);
    }
    const box = document.createElement('div');
    box.className = cls;
    box.append(h, ul);
    jiraFlagsEl.appendChild(box);
  };
  addList('Before you create this', d.flags ?? [], 'jira-flag-box');
  addList('Please verify (the AI inferred these, it did not see them)', d.needsHumanCheck ?? [], 'jira-flag-box jira-flag-verify');
  jiraFlagsEl.hidden = jiraFlagsEl.childElementCount === 0;

  jiraSummaryEl.value = d.summary;

  jiraSectionsEl.textContent = '';
  for (const key of Object.keys(jiraSectionInputs)) delete jiraSectionInputs[key];
  for (const [key, label] of JIRA_SECTIONS) {
    const wrap = document.createElement('div');
    wrap.className = 'jira-section';
    const l = document.createElement('label');
    l.className = 'jira-section-label';
    l.textContent = label;
    const ta = document.createElement('textarea');
    ta.className = 'jira-input jira-textarea';
    ta.value = d.sections[key] ?? '';
    ta.rows = Math.min(10, Math.max(2, ta.value.split('\n').length + 1));
    l.htmlFor = `jira-section-${key}`;
    ta.id = `jira-section-${key}`;
    jiraSectionInputs[key] = ta;
    wrap.append(l, ta);
    jiraSectionsEl.appendChild(wrap);
  }

  jiraEvidenceEl.textContent = '';
  if ((d.evidence ?? []).length === 0) {
    jiraEvidenceEl.textContent = 'No screenshot was captured for this failure.';
  }
  for (const ev of d.evidence ?? []) {
    const a = document.createElement('a');
    a.href = ev.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.className = 'jira-evidence-item';
    const img = document.createElement('img');
    img.src = ev.url;
    img.alt = `${ev.platform} screenshot`;
    const cap = document.createElement('span');
    cap.textContent = `${ev.platform} screenshot`;
    a.append(img, cap);
    jiraEvidenceEl.appendChild(a);
  }

  jiraPriorityEl.textContent = '';
  const priorities = d.fields.priorityOptions ?? [];
  if (priorities.length === 0) jiraPriorityEl.appendChild(jiraOption('', '(unknown — set in Jira)', true));
  for (const p of priorities) jiraPriorityEl.appendChild(jiraOption(p, p, p === d.fields.priority));

  renderJiraAssignee(d);

  const versions = d.fields.versionOptions ?? [];
  jiraFixVersionEl.textContent = '';
  jiraFixVersionEl.appendChild(jiraOption('', '— none —', !d.fields.fixVersion));
  for (const v of versions) jiraFixVersionEl.appendChild(jiraOption(v.id, v.name, d.fields.fixVersion && v.id === d.fields.fixVersion.id));
  jiraAffectsEl.textContent = '';
  jiraAffectsEl.appendChild(jiraOption('', '— none —', true));
  for (const v of versions) jiraAffectsEl.appendChild(jiraOption(v.id, v.name, false));

  jiraSiteVerEl.value = '';
  updateJiraVersionFields();

  jiraFormEl.hidden = false;
  refreshJiraButtons();
}

// Affects Version + the x.xx-post label come from the version the person reads
// off the site footer ("V: 2.19.0" -> "<BRAND> 2.19" / "2.19-post"). Never
// guessed. The -post label is for LIVE issues only; QA-site findings leave it
// unset (the pre-check label scheme isn't in the Protocol).
function updateJiraVersionFields() {
  if (!jiraDraft) return;
  const m = /(\d+)\.(\d+)/.exec(jiraSiteVerEl.value);
  jiraLabels = [];
  if (!m) {
    jiraLabelsEl.textContent = '— (enter the site version)';
    return;
  }
  const majMin = `${m[1]}.${m[2]}`;
  // Jira's version names carry suffixes ("SNG 2.19 CMS - themes/...", "SNG 2.20
  // Autumn 28/09"), so match the version NUMBER as a whole token — "2.1" must
  // not match "2.10" or "2.1.1". Exactly one match gets selected; several is
  // ambiguous, so leave it for the person rather than pick one.
  const token = new RegExp('(^|[^0-9.])' + majMin.replace('.', '[.]') + '(?![0-9.])');
  const matches = (jiraDraft.fields.versionOptions ?? []).filter(v => token.test(v.name));
  const match = matches.length === 1 ? matches[0] : null;
  jiraAffectsEl.value = match ? match.id : '';
  if (jiraDraft.environment === 'Live') {
    jiraLabels = [`${majMin}-post`];
    jiraLabelsEl.textContent = jiraLabels[0];
  } else {
    jiraLabelsEl.textContent = '— (the x.xx-post label is for live-site issues)';
  }
  // The draft states both so the QA PIC can check them (Bug Ticket Standard v6).
  jiraLabelsEl.textContent += `  ·  footer V: ${jiraSiteVerEl.value.trim()} → Affects Version ${match ? `"${match.name}"` : '(no single match)'}`;
  if (matches.length === 0) jiraLabelsEl.textContent += `  ·  no version containing ${majMin} exists in Jira — set Affects version by hand`;
  else if (matches.length > 1) jiraLabelsEl.textContent += `  ·  ${matches.length} Jira versions match ${majMin} — pick the right Affects version`;
}

jiraSiteVerEl.addEventListener('input', updateJiraVersionFields);

// ── Assignee: Ophir Oren by default (Bug Ticket Standard v6), always confirmed in the create step ──
function renderJiraAssignee(d) {
  jiraAssigneeEl.textContent = '';
  const def = d.fields.assignee;
  jiraAssigneeEl.appendChild(jiraOption('', '— choose an assignee —', !def));
  for (const u of d.fields.assigneeOptions ?? (def ? [def] : [])) {
    const isDefault = def && u.accountId === def.accountId;
    const label = `${u.displayName}${u.role ? ` — ${u.role === 'Dev' ? 'Developer' : 'QA'}` : ''}${isDefault ? ' (default)' : ''}`;
    jiraAssigneeEl.appendChild(jiraOption(u.accountId, label, isDefault));
  }
  jiraAssigneeQEl.value = '';
}

function selectedJiraAssignee() {
  const opt = jiraAssigneeEl.selectedOptions[0];
  return opt && opt.value ? { accountId: opt.value, name: opt.textContent.replace(/ \(default\)$/, '').replace(/ — (QA|Developer)$/, '') } : null;
}

function refreshJiraButtons() {
  const ready = Boolean(jiraDraft && selectedJiraAssignee());
  jiraCheckBtn.disabled = !ready;
  jiraCreateBtn.disabled = !ready || Boolean(jiraCreated);
}

jiraAssigneeEl.addEventListener('change', () => { jiraConfirmEl.hidden = true; refreshJiraButtons(); });

jiraAssigneeFindEl.addEventListener('click', async () => {
  const q = jiraAssigneeQEl.value.trim();
  if (q.length < 2) return;
  jiraAssigneeFindEl.disabled = true;
  try {
    const res = await fetch(`/jira-users?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'Search failed.');
    const users = data.users ?? [];
    if (users.length === 0) {
      jiraAssigneeQEl.value = '';
      jiraAssigneeQEl.placeholder = `No one found for "${q}"`;
      return;
    }
    for (const u of users) {
      if (![...jiraAssigneeEl.options].some(o => o.value === u.accountId)) jiraAssigneeEl.appendChild(jiraOption(u.accountId, u.displayName, false));
    }
    jiraAssigneeEl.value = users[0].accountId;
    jiraConfirmEl.hidden = true;
    refreshJiraButtons();
  } catch (e) {
    jiraAssigneeQEl.value = '';
    jiraAssigneeQEl.placeholder = e.message;
  } finally {
    jiraAssigneeFindEl.disabled = false;
  }
});

function currentJiraDraftBody() {
  const sections = {};
  for (const [key] of JIRA_SECTIONS) sections[key] = jiraSectionInputs[key].value;
  const assignee = selectedJiraAssignee();
  return {
    summary: jiraSummaryEl.value,
    sections,
    priority: jiraPriorityEl.value,
    assigneeAccountId: assignee ? assignee.accountId : '',
    fixVersionId: jiraFixVersionEl.value,
    affectsVersionId: jiraAffectsEl.value,
    labels: jiraLabels,
    evidencePlatforms: (jiraDraft.evidence ?? []).map(e => e.platform),
  };
}

// Dry run: validates against the written standard and shows exactly what would
// be sent. Sends nothing. Returns the server's answer (or null if unreachable).
async function runJiraDryRun() {
  jiraCreateBtn.disabled = true;
  jiraCheckBtn.disabled = true;
  try {
    const res = await fetch('/jira-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand: lastRunBrand, dryRun: true, draft: currentJiraDraftBody() }),
    });
    const data = await res.json();
    jiraDryRunEl.textContent = '';
    const banner = document.createElement('div');
    banner.className = 'jira-dryrun-banner';
    banner.textContent = data.note ?? data.error ?? 'Request failed.';
    jiraDryRunEl.appendChild(banner);
    if (res.ok) {
      const verdict = document.createElement('p');
      verdict.className = data.ok ? 'jira-dryrun-ok' : 'jira-dryrun-bad';
      verdict.textContent = data.ok ? 'The draft meets the written standard.' : 'Fix these before this can be created:';
      jiraDryRunEl.appendChild(verdict);
      if (!data.ok) {
        const ul = document.createElement('ul');
        for (const p of data.problems) {
          const li = document.createElement('li');
          li.textContent = p;
          ul.appendChild(li);
        }
        jiraDryRunEl.appendChild(ul);
      }
      if (data.unsetFieldsToFlagInRemarks && data.unsetFieldsToFlagInRemarks.length) {
        const p = document.createElement('p');
        p.className = 'jira-dryrun-note';
        p.textContent = `Not set (the standard says to flag these in Remarks): ${data.unsetFieldsToFlagInRemarks.join(', ')}.`;
        jiraDryRunEl.appendChild(p);
      }
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Exact request Jira would receive';
      const pre = document.createElement('pre');
      pre.textContent = `${data.wouldPostTo}\n\n${JSON.stringify(data.payload, null, 2)}\n\nThen attach: ${(data.thenAttach ?? []).join('; ') || 'nothing'}`;
      details.append(summary, pre);
      jiraDryRunEl.appendChild(details);
    }
    jiraDryRunEl.hidden = false;
    jiraDryRunEl.scrollIntoView({ block: 'nearest' });
    return res.ok ? data : null;
  } catch (e) {
    jiraDryRunEl.textContent = 'Could not reach the QA Test Center. Check that it is still running, then try again.';
    jiraDryRunEl.hidden = false;
    return null;
  } finally {
    refreshJiraButtons();
  }
}

jiraCheckBtn.addEventListener('click', () => { jiraConfirmEl.hidden = true; runJiraDryRun(); });

// Step 1 of creating: re-check the draft, then ask. Nothing is sent to Jira
// until "Yes, create it" below.
jiraCreateBtn.addEventListener('click', async () => {
  if (!jiraDraft) return;
  jiraConfirmEl.hidden = true;
  const check = await runJiraDryRun();
  if (!check || !check.ok) return;
  const assignee = selectedJiraAssignee();
  const shots = (jiraDraft.evidence ?? []).length;
  jiraConfirmTextEl.textContent =
    `Ready to create this as a new ${jiraDraft.issueType} in ${jiraDraft.project.key} (${jiraDraft.project.name}), ` +
    `assigned to ${assignee.name}, with ${shots} screenshot${shots === 1 ? '' : 's'} attached? ` +
    `Not the right developer? Go back and change the assignee first.`;
  jiraConfirmYesBtn.disabled = false;
  jiraConfirmEl.hidden = false;
});

jiraConfirmBackBtn.addEventListener('click', () => { jiraConfirmEl.hidden = true; });
// Clicking outside the question counts as Back, never as Yes.
jiraConfirmEl.addEventListener('click', e => { if (e.target === jiraConfirmEl) jiraConfirmEl.hidden = true; });

// Step 2: the explicit approval. This is the only call that writes to Jira.
jiraConfirmYesBtn.addEventListener('click', async () => {
  if (!jiraDraft || jiraCreated) return;
  jiraConfirmEl.hidden = true;
  jiraConfirmYesBtn.disabled = true;
  jiraConfirmBackBtn.disabled = true;
  jiraResultEl.hidden = true;
  jiraResultEl.className = 'jira-dryrun';
  jiraResultEl.textContent = 'Creating the ticket in Jira…';
  jiraResultEl.hidden = false;
  jiraResultEl.className = 'jira-dryrun';
  try {
    const res = await fetch('/jira-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        brand: lastRunBrand,
        dateStr: lastRunDateStr,
        ...(lastRunRef ?? {}),
        geo: jiraRowFinding.geo,
        title: jiraRowFinding.title,
        confirm: true,
        draft: currentJiraDraftBody(),
      }),
    });
    const data = await res.json();
    jiraResultEl.textContent = '';
    if (!res.ok) {
      const p = document.createElement('p');
      p.className = 'jira-dryrun-bad';
      p.textContent = data.error ?? 'Jira did not create the ticket.';
      jiraResultEl.appendChild(p);
      if (Array.isArray(data.problems)) {
        const ul = document.createElement('ul');
        for (const t of data.problems) { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); }
        jiraResultEl.appendChild(ul);
      }
      jiraConfirmYesBtn.disabled = false;
    } else {
      jiraCreated = data.ticket;
      jiraConfirmEl.hidden = true;
      const p = document.createElement('p');
      p.className = 'jira-dryrun-ok';
      p.append('Created ');
      const a = document.createElement('a');
      a.href = data.ticket.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = data.ticket.key;
      p.append(a, `. Attached: ${data.attached.length ? data.attached.join(', ') : 'no screenshots'}.`);
      jiraResultEl.appendChild(p);
      const notes = [];
      if (data.attachFailed.length) notes.push(`These screenshots could not be attached — add them by hand: ${data.attachFailed.join('; ')}.`);
      if (data.unsetFieldsToFlagInRemarks.length) notes.push(`Not set, flag in Remarks / set in Jira: ${data.unsetFieldsToFlagInRemarks.join(', ')}.`);
      if (data.affectsVersionWarning) notes.push(data.affectsVersionWarning);
      if (data.recordError) notes.push(`The ticket exists, but this page could not save its link to the Triage row (${data.recordError}). Use ${data.ticket.key}.`);
      for (const n of notes) { const q = document.createElement('p'); q.className = 'jira-dryrun-note'; q.textContent = n; jiraResultEl.appendChild(q); }
      loadTriage();
      markNoticedTicket(jiraRowFinding, data.ticket);
    }
    jiraResultEl.hidden = false;
    jiraResultEl.scrollIntoView({ block: 'nearest' });
  } catch (e) {
    jiraResultEl.textContent = 'Could not reach the QA Test Center, so it is not known whether the ticket was created. Check Jira before trying again.';
    jiraResultEl.hidden = false;
  } finally {
    jiraConfirmBackBtn.disabled = false;
    refreshJiraButtons();
  }
});


document.getElementById('jira-modal-close').addEventListener('click', closeJiraModal);
document.getElementById('jira-modal-cancel').addEventListener('click', closeJiraModal);
jiraModalEl.addEventListener('click', e => { if (e.target === jiraModalEl) closeJiraModal(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!jiraConfirmEl.hidden) { jiraConfirmEl.hidden = true; return; } // Esc on the question = Back
  if (!jiraModalEl.hidden) closeJiraModal();
});

// ── Earlier runs ─────────────────────────────────────────────────────────
// Review / Upload only learn which run just finished from the one-off
// 'all-done' message, so reloading the page used to lose them. This asks the
// server for every finished run on disk and lets the person search for one in
// a pop-up window; loading it restores exactly what 'all-done' would have set.
const earlierRunsCardEl = document.getElementById('earlier-runs-card');
const earlierRunsOpenBtn = document.getElementById('earlier-runs-open-btn');
const earlierRunsCountEl = document.getElementById('earlier-runs-count');
const runsModalEl = document.getElementById('runs-modal');
const runsModalSearchEl = document.getElementById('runs-modal-search');
const runsModalBrandEl = document.getElementById('runs-modal-brand');
const runsModalCountEl = document.getElementById('runs-modal-count');
const runsModalBodyEl = document.getElementById('runs-modal-body');
let earlierRuns = [];

const runStartedText = run => new Date(run.startedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

// Everything a person might type for a run: brand, countries, the date as
// 2026-11-23, 23 Nov 2026, Nov 23 or November, and the start time.
function runSearchText(run) {
  const d = new Date(run.startedAt);
  const month = d.toLocaleString('en-GB', { month: 'long' });
  const short = month.slice(0, 3);
  const day = d.getDate();
  return [
    run.brand, ...Object.keys(run.reportFolders), run.dateStr, runStartedText(run),
    `${day} ${month} ${d.getFullYear()}`, `${day} ${short}`, `${short} ${day}`,
  ].join(' ').toLowerCase();
}

// Every typed word must start a word of the run's text, so "SC" does not also
// find PSC, and "CA" does not find a country that merely contains it.
function matchingRuns(query, brand) {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  return earlierRuns.filter(run => {
    if (brand && run.brand !== brand) return false;
    const tokens = runSearchText(run).split(/[\s,]+/);
    return words.every(w => tokens.some(t => (/^\d{1,2}$/.test(w) ? t === w : t.startsWith(w))));
  });
}

function renderRunsModal() {
  const found = matchingRuns(runsModalSearchEl.value, runsModalBrandEl.value);
  runsModalBodyEl.innerHTML = '';
  for (const run of found) {
    const tr = document.createElement('tr');
    for (const text of [run.brand, Object.keys(run.reportFolders).join(', '), runStartedText(run)]) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'action-btn runs-modal-load';
    btn.textContent = 'Load';
    btn.setAttribute('aria-label', `Load ${run.brand} run from ${runStartedText(run)}`);
    btn.addEventListener('click', () => loadEarlierRun(run));
    const td = document.createElement('td');
    td.appendChild(btn);
    tr.appendChild(td);
    runsModalBodyEl.appendChild(tr);
  }
  runsModalCountEl.textContent = found.length === 0
    ? 'No run matches. Older runs may have been cleared from this computer after they were uploaded.'
    : `Showing ${found.length} of ${earlierRuns.length} runs, newest first.`;
}

function openRunsModal() {
  runsModalSearchEl.value = '';
  runsModalBrandEl.value = '';
  renderRunsModal();
  runsModalEl.hidden = false;
  document.body.classList.add('modal-open');
  runsModalSearchEl.focus();
}

function closeRunsModal() {
  runsModalEl.hidden = true;
  document.body.classList.remove('modal-open');
  if (!earlierRunsCardEl.hidden) earlierRunsOpenBtn.focus();
}

async function loadEarlierRuns() {
  try {
    const res = await fetch('/recent-runs');
    if (!res.ok) return;
    const data = await res.json();
    earlierRuns = Array.isArray(data.runs) ? data.runs : [];
  } catch {
    return; // The picker is a convenience; the rest of the page works without it.
  }
  runsModalBrandEl.innerHTML = '';
  runsModalBrandEl.appendChild(new Option('All brands', ''));
  for (const brand of [...new Set(earlierRuns.map(r => r.brand))].sort()) runsModalBrandEl.appendChild(new Option(brand, brand));
  earlierRunsCountEl.textContent = `${earlierRuns.length} finished run${earlierRuns.length === 1 ? '' : 's'} on this computer`;
  // A run started while the list was loading hides the card itself.
  earlierRunsCardEl.hidden = earlierRuns.length === 0 || Boolean(lastRunBrand) || runBtn.disabled;
}

earlierRunsOpenBtn.addEventListener('click', openRunsModal);
runsModalSearchEl.addEventListener('input', renderRunsModal);
runsModalBrandEl.addEventListener('change', renderRunsModal);
document.getElementById('runs-modal-close').addEventListener('click', closeRunsModal);
runsModalEl.addEventListener('click', e => { if (e.target === runsModalEl) closeRunsModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !runsModalEl.hidden) closeRunsModal(); });

function loadEarlierRun(run) {
  lastRunBrand = run.brand;
  lastRunDateStr = run.dateStr;
  lastRunRef = { excelReportFile: run.excelReportFile, reportFolders: run.reportFolders };
  resetReviewPanel();
  uploadOutputEl.hidden = true;
  uploadOutputEl.textContent = '';
  uploadOutputEl.classList.remove('error');
  reportLinkEl.textContent = '';
  excelLinkEl.textContent = '';
  setStatus(statusDetailEl, `${run.brand} run from ${new Date(run.startedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`, '');
  resultsCardEl.classList.add('visible');
  reviewBtn.hidden = false;
  reviewBtn.disabled = false;
  reviewBtn.textContent = 'Review';
  earlierRunsCardEl.hidden = true;
  closeRunsModal();
  loadTriage();
  resultsCardEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

loadEarlierRuns();

reviewBtn.addEventListener('click', async () => {
  if (!lastRunBrand || !lastRunDateStr) return;
  reviewBtn.disabled = true;
  reviewBtn.textContent = 'Reviewing…';
  resetReviewPanel();
  try {
    const res = await fetch('/review-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand: lastRunBrand, dateStr: lastRunDateStr, ...(lastRunRef ?? {}) }),
    });
    const data = await res.json();
    if (!res.ok) {
      reviewSummaryEl.textContent = data.error ?? 'Review failed.';
      reviewOutputEl.classList.add('error');
      reviewOutputEl.hidden = false;
      return;
    }

    reviewSummaryEl.textContent = data.summary;

    if (Array.isArray(data.geoBreakdown) && data.geoBreakdown.length > 0) {
      for (const row of data.geoBreakdown) {
        const tr = document.createElement('tr');
        const cell = (text, numeric, isBad) => {
          const td = document.createElement('td');
          td.textContent = String(text);
          if (numeric) td.classList.add('num');
          if (isBad) td.classList.add('has-failures');
          return td;
        };
        tr.appendChild(cell(row.geo, false, false));
        tr.appendChild(cell(row.total, true, false));
        tr.appendChild(cell(row.expected, true, false));
        tr.appendChild(cell(row.unexpected, true, row.unexpected > 0));
        tr.appendChild(cell(row.flaky, true, false));
        tr.appendChild(cell(row.skipped, true, false));
        reviewTableBodyEl.appendChild(tr);
      }
      reviewTableEl.hidden = false;
    }

    renderNoticed(Array.isArray(data.observations) ? data.observations : []);

    const findings = Array.isArray(data.findings) ? data.findings : [];
    if (findings.length > 0) {
      fillTriageVerdicts(findings);
      triageNoteEl.textContent = 'These verdicts are a best guess by the AI from what went wrong. Check them yourself before you act on them.';
    }

    reviewOutputEl.hidden = false;
  } catch (e) {
    reviewSummaryEl.textContent = 'Could not reach the QA Test Center. Check that it is still running, then try again.';
    reviewOutputEl.classList.add('error');
    reviewOutputEl.hidden = false;
  } finally {
    reviewBtn.disabled = false;
    reviewBtn.textContent = 'Review';
  }
});

uploadBtn.addEventListener('click', async () => {
  if (!lastRunBrand || !lastRunDateStr) return;
  uploadBtn.disabled = true;
  uploadBtn.textContent = 'Uploading… (a few minutes per country)';
  uploadOutputEl.hidden = true;
  uploadOutputEl.classList.remove('error');
  // One line per step (OneDrive folder written, traces cleared…).
  const appendNotes = notes => {
    if (!Array.isArray(notes) || notes.length === 0) return;
    const list = document.createElement('ul');
    list.className = 'upload-notes';
    for (const line of notes) {
      const item = document.createElement('li');
      item.textContent = line;
      if (/did not finish|WARNING|could not/i.test(line)) item.classList.add('review-attention-note');
      list.appendChild(item);
    }
    uploadOutputEl.appendChild(list);
  };
  try {
    const res = await fetch('/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brand: lastRunBrand, dateStr: lastRunDateStr, ...(lastRunRef ?? {}) }),
    });
    const data = await res.json();
    uploadOutputEl.innerHTML = '';
    if (!res.ok) {
      const label = document.createElement('p');
      label.textContent = data.error ?? 'Upload failed.';
      uploadOutputEl.appendChild(label);
      appendNotes(data.notes);
      uploadOutputEl.classList.add('error');
    } else {
      const label = document.createElement('p');
      label.textContent = 'Uploaded to OneDrive. The QA Automated Regression page shows it on its next refresh.';
      uploadOutputEl.appendChild(label);
      appendNotes(data.notes);
      if (data.scopeNote) {
        const note = document.createElement('p');
        note.className = 'review-attention-note';
        note.textContent = data.scopeNote;
        uploadOutputEl.appendChild(note);
      }
    }
    uploadOutputEl.hidden = false;
  } catch (e) {
    uploadOutputEl.textContent = 'Could not reach the QA Test Center. Check that it is still running, then try again.';
    uploadOutputEl.classList.add('error');
    uploadOutputEl.hidden = false;
  } finally {
    uploadBtn.disabled = false;
    uploadBtn.textContent = 'Upload to OneDrive';
  }
});

// Cancel backs all the way out — Reeve's own call was that this should
// reset the whole page, not just collapse the Review panel, so the next
// action starts from a genuinely clean slate rather than a half-reset UI.
reviewCancelBtn.addEventListener('click', () => {
  location.reload();
});

// ── Visual Check sub-tabs (Compare / Investigate) ────────────────────────
// Same sessionStorage-persistence idea as the top-level tabs (survives a
// refresh, resets on a fresh visit), scoped under its own key so switching
// the main tab away and back doesn't reset which sub-tab was active.
const SUBTAB_STORAGE_KEY = 'qaTestCenter.visualSubtab';

function activateSubtab(name) {
  const btn = document.querySelector(`.subtab[data-subtab="${name}"]`);
  const panel = document.getElementById(`subtab-${name}`);
  if (!btn || !panel) return false;
  for (const b of document.querySelectorAll('.subtab')) b.classList.remove('active');
  for (const p of document.querySelectorAll('.subtab-panel')) p.classList.remove('active');
  btn.classList.add('active');
  panel.classList.add('active');
  return true;
}

for (const btn of document.querySelectorAll('.subtab')) {
  btn.addEventListener('click', () => {
    const name = btn.dataset.subtab;
    activateSubtab(name);
    try { sessionStorage.setItem(SUBTAB_STORAGE_KEY, name); } catch { /* ignore */ }
  });
}

(function restoreActiveSubtab() {
  let saved = null;
  try { saved = sessionStorage.getItem(SUBTAB_STORAGE_KEY); } catch { /* ignore */ }
  if (saved) activateSubtab(saved);
})();

// ── Visual Check ────────────────────────────────────────────────────────
const visualModeSelect = document.getElementById('visual-mode-select');
const visualWidgetUpload = document.getElementById('visual-widget-upload');
const visualWidgetSites = document.getElementById('visual-widget-sites');
const visualWidgetCampaign = document.getElementById('visual-widget-campaign');
const visualWidgetFigma = document.getElementById('visual-widget-figma');
const visualFigmaUrl = document.getElementById('visual-figma-url');
const visualFigmaSiteUrl = document.getElementById('visual-figma-site-url');
const visualExportPdfBtn = document.getElementById('visual-export-pdf-btn');
const visualExportXlsxBtn = document.getElementById('visual-export-xlsx-btn');
const visualExportStatusEl = document.getElementById('visual-export-status');
let lastVisualResult = null;
const visualFileLabel = document.getElementById('visual-file-label');
const visualFileInput = document.getElementById('visual-file-input');
const visualSiteUrl = document.getElementById('visual-site-url');
const visualQaUrl = document.getElementById('visual-qa-url');
const visualProdUrl = document.getElementById('visual-prod-url');
const visualBannerInput = document.getElementById('visual-banner-input');
const visualPopupInput = document.getElementById('visual-popup-input');
const visualTncInput = document.getElementById('visual-tnc-input');
const visualCampaignSiteUrl = document.getElementById('visual-campaign-site-url');
const visualRunBtn = document.getElementById('visual-run-btn');
const visualStatusEl = document.getElementById('visual-status');
const visualResultsCard = document.getElementById('visual-results-card');
const visualErrorEl = document.getElementById('visual-error');
const visualReportBodyEl = document.getElementById('visual-report-body');
const visualProgressBar = document.getElementById('visual-progress-bar');

const VISUAL_FILE_LABELS = {
  'document-vs-site': 'Document',
  'asset-vs-site': 'Asset (image)',
};

// Labels for the two large side-by-side panes, per section kind — "b" is
// always the live site (or Production site); for asset/popup checks
// specifically it's the one frame Claude judged most relevant, not every
// frame captured.
const PANE_LABELS = {
  'document-vs-site': { a: 'Reference Document', b: 'Live Site' },
  'asset-vs-site': { a: 'Uploaded Asset', b: 'Live Site' },
  'site-vs-site': { a: 'QA Site', b: 'Production Site' },
  'figma-vs-site': { a: 'Figma Mockup', b: 'Live Site' },
  banner: { a: 'Banner Image', b: 'Live Site' },
  popup: { a: 'Pop-up Image', b: 'Live Site' },
};

const STATUS_META = {
  matched: { label: 'Matched', icon: '✅', variant: 'passed' },
  not_matched: { label: 'Not Matched', icon: '❌', variant: 'failed' },
  issue_found: { label: 'Issue Found', icon: '⚠️', variant: 'running' },
  no_issues_found: { label: 'No Issues Found', icon: '✅', variant: 'passed' },
};

function updateVisualWidgets() {
  const mode = visualModeSelect.value;
  const isUploadMode = mode === 'document-vs-site' || mode === 'asset-vs-site';
  const isCampaign = mode === 'campaign-vs-site';
  visualWidgetUpload.hidden = !isUploadMode;
  visualWidgetSites.hidden = mode !== 'site-vs-site';
  visualWidgetCampaign.hidden = !isCampaign;
  visualWidgetFigma.hidden = mode !== 'figma-vs-site';
  if (isUploadMode) {
    visualFileLabel.textContent = VISUAL_FILE_LABELS[mode];
    visualFileInput.accept = mode === 'asset-vs-site' ? '.png,.jpg,.jpeg,.webp,.gif,.svg' : '.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.webp,.gif,.svg';
  }
}

visualModeSelect.addEventListener('change', updateVisualWidgets);
updateVisualWidgets();

// Click any comparison pane or thumbnail to open it full-size in a new tab.
// A full-page screenshot shrunk into a fixed-height pane is often unreadable
// as-is. Delegated on the results card (not per-image) since these images
// are inserted via innerHTML from buildSectionHtml()'s HTML strings, not
// created as DOM elements one at a time. Same blob: URL pattern used
// elsewhere in the app — Chrome blocks a top-level navigation straight to a
// data: URI, but not to a blob: URL created from one.
visualResultsCard.addEventListener('click', (e) => {
  const img = e.target.closest('.visual-compare-img, .visual-thumb');
  if (!img || !img.src) return;
  fetch(img.src)
    .then(r => r.blob())
    .then(blob => window.open(URL.createObjectURL(blob), '_blank'));
});

const SEVERITY_META = {
  critical: { label: 'Critical', variant: 'failed' },
  major: { label: 'Major', variant: 'running' },
  minor: { label: 'Minor', variant: '' },
};

// Builds one section's markup (status badge + compare panes w/ close-up
// crop + collapsed "extra frames" + breakdown table + findings list) as a
// plain HTML string — shared by the single-mode reports (Document/Asset/
// Site vs Site) and by each of the up-to-three sub-reports inside a
// Campaign Materials vs Site result, so both paths render identically
// instead of maintaining two copies of this markup.
function buildSectionHtml(sectionData, labels) {
  if (sectionData.error) {
    return `<div class="visual-error">${escapeHtml(sectionData.error)}</div>`;
  }

  const statusMeta = STATUS_META[sectionData.status] || STATUS_META.issue_found;
  let html = `<span class="status-pill ${statusMeta.variant} visual-status-pill">${statusMeta.icon} ${statusMeta.label}</span>`;

  if (sectionData.images) {
    const siteThumbs = (Array.isArray(sectionData.images.b) ? sectionData.images.b : [sectionData.images.b]).filter(Boolean);
    const bestIndex = Number.isInteger(sectionData.bestFrameIndex) ? sectionData.bestFrameIndex : 0;
    const fullBestSrc = siteThumbs[bestIndex] || siteThumbs[0];
    // Prefer the cropped close-up Claude's bounding box produced — a whole
    // full-page screenshot shrunk into the pane is unreadable on a tall
    // page. Falls back to the full frame whenever no usable crop exists.
    const usingCrop = !!sectionData.images.matchCrop;
    const bestSrc = sectionData.images.matchCrop || fullBestSrc;
    // When the reference document named specific pages to check (Document
    // vs Site only), each site frame's real URL is known — show that
    // instead of a bare "Live Site" label so it's clear which page is which.
    const bLabels = Array.isArray(sectionData.images.bLabels) ? sectionData.images.bLabels : null;
    const bLabel = usingCrop
      ? `${labels.b} — Close-up`
      : (bLabels?.[bestIndex] ? `${labels.b} — ${bLabels[bestIndex]}` : labels.b);

    const panes = [];
    if (sectionData.images.a) {
      panes.push(`
        <div class="visual-compare-pane">
          <span class="visual-pane-label">${escapeHtml(labels.a)}</span>
          <img src="${sectionData.images.a}" class="visual-compare-img" alt="${escapeHtml(labels.a)}" title="Click to view full size" />
        </div>
      `);
    } else if (sectionData.images.aText) {
      // A Word/Excel reference has no image to show — display the same
      // extracted text Claude actually compared against instead of leaving
      // this pane blank.
      panes.push(`
        <div class="visual-compare-pane">
          <span class="visual-pane-label">${escapeHtml(labels.a)} (extracted text)</span>
          <pre class="visual-compare-text">${escapeHtml(sectionData.images.aText)}</pre>
        </div>
      `);
    }
    if (bestSrc) {
      panes.push(`
        <div class="visual-compare-pane">
          <span class="visual-pane-label">${escapeHtml(bLabel)}</span>
          <img src="${bestSrc}" class="visual-compare-img" alt="${escapeHtml(bLabel)}" title="Click to view full size" />
        </div>
      `);
    }
    html += `<div class="visual-compare">${panes.join('')}</div>`;

    // Extra frames (asset/banner/popup checks, when a carousel is involved)
    // stay available for transparency without cluttering the primary view
    // — tucked behind a collapsed <details>, same pattern as the
    // Dashboard's day-cards. Always includes the full (uncropped) best
    // frame too, so the close-up above can be checked against its
    // original context.
    const extraThumbs = usingCrop ? [fullBestSrc, ...siteThumbs] : siteThumbs;
    if (extraThumbs.length > 1 || usingCrop) {
      const extraHtml = extraThumbs
        .map((src, i) => {
          const isFullBest = usingCrop ? i === 0 : i === bestIndex;
          // Map back to the real siteThumbs index for the label lookup —
          // when usingCrop, index 0 is the prepended full best frame
          // (== bestIndex in the original array), and every later index is
          // shifted by one.
          const srcIndex = usingCrop ? (i === 0 ? bestIndex : i - 1) : i;
          const url = bLabels?.[srcIndex];
          const label = usingCrop
            ? (i === 0 ? (url ? `Full page (uncropped) — ${url}` : 'Full page (uncropped)') : (url || `Site frame ${srcIndex}`))
            : (url || `Site frame ${i}`);
          return `<img src="${src}" class="visual-thumb${isFullBest ? ' visual-thumb-best' : ''}" alt="${label}" title="${label}" />`;
        })
        .join('');
      html += `
        <details class="visual-extra-frames">
          <summary>See all frames checked</summary>
          <div class="visual-extra-frames-body">${extraHtml}</div>
        </details>
      `;
    }
  }

  const breakdown = sectionData.breakdown || [];
  if (breakdown.length > 0) {
    html += `
      <table class="visual-breakdown-table">
        <thead>
          <tr><th>Field</th><th>On Asset / Reference</th><th>On Site</th><th></th></tr>
        </thead>
        <tbody>
          ${breakdown.map(row => `
            <tr>
              <td>${escapeHtml(row.field)}</td>
              <td>${escapeHtml(row.assetValue)}</td>
              <td>${escapeHtml(row.siteValue)}</td>
              <td class="visual-breakdown-check">${row.match ? '<span class="visual-check-yes">✓</span>' : '<span class="visual-check-no">✗</span>'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  const findings = sectionData.findings || [];
  if (findings.length > 0) {
    html += `<div class="visual-findings">${findings.map(f => {
      const meta = SEVERITY_META[f.severity] || SEVERITY_META.minor;
      return `
        <div class="visual-finding">
          <span class="status-pill ${meta.variant}">${meta.label}</span>
          <div class="visual-finding-body">
            <strong>${escapeHtml(f.title)}</strong>
            ${f.location ? `<span class="visual-finding-location">${escapeHtml(f.location)}</span>` : ''}
            <p>${escapeHtml(f.description)}</p>
          </div>
        </div>
      `;
    }).join('')}</div>`;
  }

  return html;
}

const CAMPAIGN_SECTIONS = [
  { key: 'banner', title: 'Banner' },
  { key: 'popup', title: 'Pop-up' },
  { key: 'tnc', title: 'Terms & Conditions' },
];

function renderVisualResults(data) {
  visualResultsCard.classList.add('visible');
  visualErrorEl.hidden = true;
  visualReportBodyEl.innerHTML = '';

  if (data.error) {
    visualErrorEl.hidden = false;
    visualErrorEl.textContent = data.error;
    return;
  }

  if (data.mode === 'campaign-vs-site') {
    const overallMeta = STATUS_META[data.overallStatus] || STATUS_META.issue_found;
    let html = `<div class="visual-status-badge"><span class="status-pill ${overallMeta.variant} visual-status-pill">${overallMeta.icon} Overall: ${overallMeta.label}</span></div>`;

    for (const { key, title } of CAMPAIGN_SECTIONS) {
      const section = data.sections && data.sections[key];
      if (!section) continue;
      html += `
        <div class="visual-section">
          <h3 class="visual-section-title">${escapeHtml(title)}</h3>
          ${buildSectionHtml(section, PANE_LABELS[key] || { a: 'Reference', b: 'Live Site' })}
        </div>
      `;
    }

    if (data.model) {
      html += `<div class="visual-model-note">Powered by Claude (${escapeHtml(data.model)})</div>`;
    }

    visualReportBodyEl.innerHTML = html;
    return;
  }

  let html = buildSectionHtml(data, PANE_LABELS[data.mode] || { a: 'Reference', b: 'Live Site' });
  if (data.model) {
    html += `<div class="visual-model-note">Powered by Claude (${escapeHtml(data.model)})</div>`;
  }
  visualReportBodyEl.innerHTML = html;
}

visualRunBtn.addEventListener('click', () => {
  const mode = visualModeSelect.value;
  const formData = new FormData();
  formData.append('mode', mode);

  if (mode === 'site-vs-site') {
    if (!visualQaUrl.value.trim() || !visualProdUrl.value.trim()) {
      setStatus(visualStatusEl, 'Enter both URLs', 'failed');
      return;
    }
    formData.append('qaUrl', visualQaUrl.value.trim());
    formData.append('prodUrl', visualProdUrl.value.trim());
  } else if (mode === 'figma-vs-site') {
    if (!visualFigmaUrl.value.trim() || !visualFigmaSiteUrl.value.trim()) {
      setStatus(visualStatusEl, 'Enter a Figma frame URL and a site URL', 'failed');
      return;
    }
    formData.append('figmaUrl', visualFigmaUrl.value.trim());
    formData.append('siteUrl', visualFigmaSiteUrl.value.trim());
  } else if (mode === 'campaign-vs-site') {
    const hasBanner = !!visualBannerInput.files[0];
    const hasPopup = !!visualPopupInput.files[0];
    const tncText = visualTncInput.value.trim();
    if (!visualCampaignSiteUrl.value.trim() || (!hasBanner && !hasPopup && !tncText)) {
      setStatus(visualStatusEl, 'Enter a site URL + at least one material', 'failed');
      return;
    }
    formData.append('siteUrl', visualCampaignSiteUrl.value.trim());
    if (hasBanner) formData.append('bannerImage', visualBannerInput.files[0]);
    if (hasPopup) formData.append('popupImage', visualPopupInput.files[0]);
    if (tncText) formData.append('tncText', tncText);
  } else {
    if (!visualFileInput.files[0] || !visualSiteUrl.value.trim()) {
      setStatus(visualStatusEl, 'Pick a file and enter a site URL', 'failed');
      return;
    }
    formData.append('file', visualFileInput.files[0]);
    formData.append('siteUrl', visualSiteUrl.value.trim());
  }

  visualRunBtn.disabled = true;
  setStatus(visualStatusEl, 'Analyzing…', 'running');
  visualResultsCard.classList.remove('visible');
  visualProgressBar.classList.add('active');

  fetch('/visual-check', { method: 'POST', body: formData })
    .then(res => res.json())
    .then(data => {
      visualRunBtn.disabled = false;
      visualProgressBar.classList.remove('active');
      if (data.error) {
        setStatus(visualStatusEl, 'Error', 'failed');
      } else {
        const statusKey = data.mode === 'campaign-vs-site' ? data.overallStatus : data.status;
        const meta = STATUS_META[statusKey] || STATUS_META.issue_found;
        setStatus(visualStatusEl, meta.label, meta.variant);
      }
      lastVisualResult = data.error ? null : data;
      visualExportPdfBtn.disabled = !lastVisualResult;
      visualExportXlsxBtn.disabled = !lastVisualResult;
      visualExportStatusEl.hidden = true;
      renderVisualResults(data);
    })
    .catch(() => {
      visualRunBtn.disabled = false;
      visualProgressBar.classList.remove('active');
      setStatus(visualStatusEl, 'Request failed', 'failed');
      lastVisualResult = null;
      visualExportPdfBtn.disabled = true;
      visualExportXlsxBtn.disabled = true;
      renderVisualResults({ error: 'The request failed — check your connection and try again.' });
    });
});

function exportVisualResult(format, btn) {
  if (!lastVisualResult) return;
  const originalLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Exporting…';
  visualExportStatusEl.hidden = true;
  visualExportStatusEl.classList.remove('visual-export-status-error');

  // Success comes back as the file itself (saved to the browser's Downloads
  // folder below); failures come back as JSON with an error message.
  fetch('/visual-check/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: lastVisualResult, format }),
  })
    .then(async res => {
      if ((res.headers.get('Content-Type') || '').includes('application/json')) {
        const result = await res.json();
        throw new Error(result.error || 'Export failed.');
      }
      const disposition = res.headers.get('Content-Disposition') || '';
      const nameMatch = disposition.match(/filename="?([^";]+)"?/);
      return { blob: await res.blob(), filename: nameMatch ? nameMatch[1] : `visual-check-report.${format}` };
    })
    .then(({ blob, filename }) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      btn.disabled = false;
      btn.textContent = originalLabel;
      visualExportStatusEl.hidden = false;
      visualExportStatusEl.textContent = `Downloaded: ${filename}`;
    })
    .catch(err => {
      btn.disabled = false;
      btn.textContent = originalLabel;
      visualExportStatusEl.hidden = false;
      visualExportStatusEl.classList.add('visual-export-status-error');
      visualExportStatusEl.textContent = err instanceof TypeError
        ? 'Export failed — check your connection and try again.'
        : err.message;
    });
}

visualExportPdfBtn.addEventListener('click', () => exportVisualResult('pdf', visualExportPdfBtn));
visualExportXlsxBtn.addEventListener('click', () => exportVisualResult('xlsx', visualExportXlsxBtn));

// ── Visual Check: Investigate (site crawl) ───────────────────────────────
const investigateUrlInput = document.getElementById('investigate-url');
const investigateTermsInput = document.getElementById('investigate-terms');
const investigateExcludeInput = document.getElementById('investigate-exclude');
const investigateSmartMatch = document.getElementById('investigate-smart-match');
const investigateRunBtn = document.getElementById('investigate-run-btn');
const investigateStopBtn = document.getElementById('investigate-stop-btn');
const investigateStatusEl = document.getElementById('investigate-status');
const investigateProgressEl = document.getElementById('investigate-progress');
const investigateExportBtn = document.getElementById('investigate-export-btn');
const investigateCappedNote = document.getElementById('investigate-capped-note');
const investigateTheadRow = document.getElementById('investigate-thead-row');
const investigateTbody = document.getElementById('investigate-tbody');
const investigateEmptyEl = document.getElementById('investigate-empty');
const investigateResultsCard = document.getElementById('investigate-results-card');
const investigateProgressBar = document.getElementById('investigate-progress-bar');

let investigateSessionId = null;
let investigateSource = null;
let investigateTerms = [];
let investigateRows = []; // { url, status, mentions: { term: count }, aiFlags: Set<term> }

function investigateStatusBadge(status) {
  if (status === 'error') return '<span class="investigate-status-badge investigate-status-dead">Error</span>';
  if (typeof status === 'number' && status >= 200 && status < 400) {
    return `<span class="investigate-status-badge investigate-status-live">Live (${status})</span>`;
  }
  return `<span class="investigate-status-badge investigate-status-dead">${status}</span>`;
}

function investigateMentionsCell(row) {
  if (investigateTerms.length === 0) return '';
  return investigateTerms
    .map(term => {
      const count = row.mentions[term] ?? 0;
      const aiHit = row.aiFlags.has(term);
      let valueHtml;
      if (count > 0) valueHtml = `<span class="count-hit">${count}</span>`;
      else if (aiHit) valueHtml = '<span class="ai-flag">AI match</span>';
      else valueHtml = '<span class="count-zero">0</span>';
      return `<span class="investigate-mentions-term"><strong>${escapeHtml(term)}:</strong> ${valueHtml}</span>`;
    })
    .join('');
}

function renderInvestigateRow(row) {
  const tr = document.createElement('tr');
  tr.dataset.url = row.url;
  const urlCell = `<a href="${escapeHtml(row.url)}" target="_blank" rel="noopener" class="investigate-url-link">${escapeHtml(row.url)}</a>`;
  const mentionsCell = investigateTerms.length > 0 ? `<td>${investigateMentionsCell(row)}</td>` : '';
  tr.innerHTML = `<td>${urlCell}</td><td>${investigateStatusBadge(row.status)}</td>${mentionsCell}`;
  return tr;
}

function refreshInvestigateRow(row) {
  const tr = investigateTbody.querySelector(`tr[data-url="${CSS.escape(row.url)}"]`);
  if (!tr) return;
  const replacement = renderInvestigateRow(row);
  tr.replaceWith(replacement);
}

function resetInvestigateTable() {
  investigateRows = [];
  investigateTbody.innerHTML = '';
  investigateEmptyEl.style.display = 'block';
  investigateCappedNote.hidden = true;
  investigateExportBtn.disabled = true;

  investigateTheadRow.innerHTML = '<th>URL</th><th>Status</th>';
  if (investigateTerms.length > 0) {
    const th = document.createElement('th');
    th.textContent = 'Mentions';
    investigateTheadRow.appendChild(th);
  }
}

function investigateEndRun(label, variant) {
  setStatus(investigateStatusEl, label, variant);
  investigateRunBtn.disabled = false;
  investigateStopBtn.disabled = true;
  investigateProgressBar.classList.remove('active');
  if (investigateSource) investigateSource.close();
  investigateSource = null;
  investigateSessionId = null;
  investigateExportBtn.disabled = investigateRows.length === 0;
}

investigateRunBtn.addEventListener('click', () => {
  const seedUrl = investigateUrlInput.value.trim();
  if (!seedUrl) {
    setStatus(investigateStatusEl, 'Enter a site URL', 'failed');
    return;
  }

  // Both fields are now textareas so terms/patterns can be typed one per
  // line as well as comma-separated — split on either.
  investigateTerms = investigateTermsInput.value
    .split(/[,\n]/)
    .map(t => t.trim())
    .filter(Boolean);
  const excludePatterns = investigateExcludeInput.value
    .split(/[,\n]/)
    .map(p => p.trim())
    .filter(Boolean);
  const smartMatch = investigateSmartMatch.checked && investigateTerms.length > 0;

  investigateRunBtn.disabled = true;
  investigateStopBtn.disabled = false;
  investigateProgressEl.textContent = '';
  setStatus(investigateStatusEl, 'Crawling…', 'running');
  investigateProgressBar.classList.add('active');
  investigateResultsCard.classList.add('visible');
  resetInvestigateTable();

  const params = new URLSearchParams({
    url: seedUrl,
    terms: investigateTerms.join(','),
    exclude: excludePatterns.join(','),
    smartMatch: String(smartMatch),
  });

  investigateSource = new EventSource(`/investigate?${params.toString()}`);

  investigateSource.onmessage = event => {
    const data = JSON.parse(event.data);

    if (data.type === 'session') {
      investigateSessionId = data.sessionId;
      return;
    }

    if (data.type === 'page') {
      const row = { url: data.page.url, status: data.page.status, mentions: data.page.mentions, aiFlags: new Set() };
      investigateRows.push(row);
      investigateEmptyEl.style.display = 'none';
      investigateTbody.appendChild(renderInvestigateRow(row));
      investigateProgressEl.textContent = `${investigateRows.length} page(s) crawled…`;
      return;
    }

    if (data.type === 'error') {
      investigateEndRun('Error', 'failed');
      investigateProgressEl.textContent = data.message;
      return;
    }

    if (data.type === 'stopped') {
      investigateEndRun('Stopped', 'failed');
      return;
    }

    if (data.type === 'done') {
      // Smart-match hits arrive folded into the same 'done' payload — apply
      // them to already-rendered rows before flipping the run to finished,
      // so the AI-flagged cells show up on first paint, not a beat later.
      for (const [term, urls] of Object.entries(data.smartMatches || {})) {
        for (const url of urls) {
          const row = investigateRows.find(r => r.url === url);
          if (row) row.aiFlags.add(term);
        }
      }
      for (const row of investigateRows) {
        if (row.aiFlags.size > 0) refreshInvestigateRow(row);
      }

      if (data.capped) {
        investigateCappedNote.hidden = false;
        investigateCappedNote.textContent = `Stopped at the 200-page cap — this site has more pages than were crawled.`;
      }

      investigateProgressEl.textContent = `${data.pagesCrawled} page(s) crawled.`;
      investigateEndRun('Done', 'passed');
      return;
    }
  };

  investigateSource.onerror = () => {
    investigateEndRun('Connection lost', 'failed');
  };
});

investigateStopBtn.addEventListener('click', () => {
  investigateStopBtn.disabled = true;
  if (!investigateSessionId) return;
  fetch(`/investigate/${investigateSessionId}/stop`, { method: 'POST' }).catch(() => {});
});

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

investigateExportBtn.addEventListener('click', () => {
  const headers = ['URL', 'Status', ...investigateTerms.map(t => `Mentions: ${t}`)];
  const lines = [headers.map(csvEscape).join(',')];

  for (const row of investigateRows) {
    const statusText = row.status === 'error' ? 'Error' : String(row.status);
    const mentionCells = investigateTerms.map(term => {
      const count = row.mentions[term] ?? 0;
      if (count > 0) return String(count);
      return row.aiFlags.has(term) ? 'AI match' : '0';
    });
    lines.push([row.url, statusText, ...mentionCells].map(csvEscape).join(','));
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `investigate-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

// ── JIRA Checker tab (POC) ───────────────────────────────────────────────────
// Load Ticket -> ready? show test-case card + Check, or show a drafted
// clarification comment + Commit-to-Hold. Check runs a real Playwright spec
// server-side (never AI-generated code) and shows the drafted house-style
// comment. Commit is the only button that changes Jira ticket state.
(function jiraChecker() {
  const keyInput = document.getElementById('jira-key-input');
  const loadBtn = document.getElementById('jira-load-btn');

  const ticketCard = document.getElementById('jira-ticket-card');
  const ticketTitle = document.getElementById('jira-ticket-title');
  const ticketStatusPill = document.getElementById('jira-ticket-status');

  const testCasesBox = document.getElementById('jira-test-cases-box');
  const testCasesList = document.getElementById('jira-test-cases-list');

  const notReadyBox = document.getElementById('jira-not-ready');
  const notReadyReason = document.getElementById('jira-not-ready-reason');
  const clarificationBox = document.getElementById('jira-clarification-box');
  const clarificationText = document.getElementById('jira-clarification-text');
  const holdBtn = document.getElementById('jira-hold-btn');

  const readyBox = document.getElementById('jira-ready');
  const phaseEl = document.getElementById('jira-phase');
  const testTypeEl = document.getElementById('jira-test-type');
  const confidenceEl = document.getElementById('jira-confidence');
  const checkItemsList = document.getElementById('jira-check-items');
  const checkBtn = document.getElementById('jira-check-btn');
  const contentMismatchNote = document.getElementById('jira-content-mismatch-note');
  const compareAltBtn = document.getElementById('jira-compare-alt-btn');

  const visualReadyBox = document.getElementById('jira-visual-ready');
  const visualPhaseEl = document.getElementById('jira-visual-phase');
  const visualExplainerEl = document.getElementById('jira-visual-explainer');
  const visualDetailEl = document.getElementById('jira-visual-detail');

  // A "visual check" isn't one fixed thing — asset-vs-site (a new/changed
  // image, checked against one live site) and site-vs-site (QA vs
  // Production content mismatch) need different explanations and inputs.
  function describeVisualCheck(vc) {
    if (vc.kind === 'asset-vs-site') {
      visualExplainerEl.innerHTML = 'No automated functional test matches this ticket &mdash; but it has an attached image, so it looks like a <strong>new/changed asset check</strong> instead.';
      visualDetailEl.innerHTML = `<strong>Reference asset:</strong> ${vc.attachmentFilename} &nbsp; <strong>vs live site:</strong> ${vc.siteUrl}`;
    } else {
      visualExplainerEl.innerHTML = 'No automated functional test matches this ticket &mdash; but it looks like a <strong>QA vs Production content/visual comparison</strong> instead.';
      visualDetailEl.innerHTML = `<strong>QA:</strong> ${vc.qaUrl} &nbsp; <strong>vs Production:</strong> ${vc.liveUrl}`;
    }
  }
  const visualCheckItemsList = document.getElementById('jira-visual-check-items');
  const compareBtn = document.getElementById('jira-compare-btn');

  const resultCard = document.getElementById('jira-result-card');
  const resultPhasePill = document.getElementById('jira-result-phase');
  const resultStatusPill = document.getElementById('jira-result-status');
  const commentPreview = document.getElementById('jira-comment-preview');
  const evidenceGallery = document.getElementById('jira-evidence-gallery');
  const videoNote = document.getElementById('jira-video-note');
  const commitBtn = document.getElementById('jira-commit-btn');
  const cancelBtn = document.getElementById('jira-cancel-btn');

  function phaseLabel(phase) {
    return phase === 'post-check' ? 'Post-Check' : 'Pre-Check';
  }

  const outcomeCard = document.getElementById('jira-commit-outcome');
  const outcomeText = document.getElementById('jira-commit-outcome-text');

  const retestBanner = document.getElementById('jira-retest-banner');
  const retestText = document.getElementById('jira-retest-text');
  const readinessBox = document.getElementById('jira-readiness-box');
  const readinessList = document.getElementById('jira-readiness-list');
  const startBox = document.getElementById('jira-startchecks-box');
  const startList = document.getElementById('jira-startchecks-list');
  const startRecheckBtn = document.getElementById('jira-startchecks-recheck');
  const priorsBox = document.getElementById('jira-priors-box');
  const priorsWarning = document.getElementById('jira-priors-warning');
  const priorsList = document.getElementById('jira-priors-list');
  const retestBox = document.getElementById('jira-retest-box');
  const retestList = document.getElementById('jira-retest-list');
  const bugBox = document.getElementById('jira-bug-box');
  const bugDraftBtn = document.getElementById('jira-bug-draft-btn');
  const bugSplitBtn = document.getElementById('jira-bug-split-btn');
  const bugSkip = document.getElementById('jira-bug-skip');
  const bugFlags = document.getElementById('jira-bug-flags');
  const bugForms = document.getElementById('jira-bug-forms');

  // Post-check FAIL files new linked bug ticket(s) as part of Commit. The
  // forms below hold the editable drafts; collectBugTickets() reads them back.
  const BUG_SECTIONS = [
    ['summaryOfBug', 'Summary of Bug'], ['affectedGeo', 'Affected GEO'], ['affectedPlatform', 'Affected Platform'],
    ['affectedPages', 'Affected Pages'], ['environment', 'Environment'], ['stepsToReplicate', 'Steps to Replicate'],
    ['actualResult', 'Actual Result'], ['expectedResult', 'Expected Result'], ['impactNotes', 'Impact/Notes'], ['ccQaTeam', 'CC'],
  ];
  let bugDrafted = false;

  function showBugBox(phase, success) {
    const show = phase === 'post-check' && !success;
    bugBox.hidden = !show;
    if (!show) { bugForms.innerHTML = ''; bugDrafted = false; bugSkip.checked = false; bugFlags.textContent = ''; }
  }

  function optionEl(value, label, selected) {
    const o = document.createElement('option');
    o.value = value; o.textContent = label; o.selected = !!selected;
    return o;
  }

  function renderBugForms(data) {
    bugForms.innerHTML = '';
    bugFlags.textContent = (data.flags ?? []).map(f => `⚠️ ${f}`).join('\n');
    bugFlags.style.whiteSpace = 'pre-wrap';
    for (const d of data.drafts) {
      const card = document.createElement('div');
      card.className = 'test-case-block';
      card.dataset.draftId = d.id;
      const head = document.createElement('p');
      head.innerHTML = `<strong>${d.id}</strong> — covers: `;
      head.append(document.createTextNode(d.failingItems.join(' | ')));
      card.appendChild(head);
      if (d.needsHumanCheck?.length) {
        const n = document.createElement('p');
        n.className = 'video-note';
        n.style.whiteSpace = 'pre-wrap';
        n.textContent = d.needsHumanCheck.map(x => `⚠️ ${x}`).join('\n');
        card.appendChild(n);
      }
      const addField = (labelText, el) => {
        const l = document.createElement('label');
        l.style.display = 'block';
        l.append(`${labelText} `, el);
        card.appendChild(l);
        return el;
      };
      const summary = document.createElement('input');
      summary.type = 'text'; summary.value = d.summary; summary.style.width = '100%'; summary.dataset.field = 'summary';
      addField('Summary', summary);
      for (const [k, label] of BUG_SECTIONS) {
        const ta = document.createElement('textarea');
        ta.value = d.sections[k]; ta.dataset.section = k; ta.style.width = '100%';
        ta.rows = k === 'stepsToReplicate' || k === 'summaryOfBug' ? 4 : 2;
        addField(label, ta);
      }
      const priority = document.createElement('select');
      priority.dataset.field = 'priority';
      for (const p of data.options.priorityOptions) priority.appendChild(optionEl(p, p, p === data.options.defaultPriority));
      addField('Priority', priority);
      const assignee = document.createElement('select');
      assignee.dataset.field = 'assigneeAccountId';
      assignee.appendChild(optionEl('', '— choose the developer (Ophir Oren by default; always asked) —', true));
      for (const u of data.options.assigneeOptions) assignee.appendChild(optionEl(u.accountId, u.displayName, false));
      addField('Assignee', assignee);
      const search = document.createElement('input');
      search.type = 'text'; search.placeholder = 'Other developer — type a name, press Enter';
      search.addEventListener('keydown', async ev => {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        try {
          const r = await fetch(`/jira/users?q=${encodeURIComponent(search.value)}`);
          const j = await r.json();
          for (const u of j.users ?? []) assignee.appendChild(optionEl(u.accountId, u.displayName, false));
          if (!(j.users ?? []).length) alert('No Jira user found for that name.');
        } catch (e) { alert(`Could not search Jira: ${e}`); }
      });
      card.appendChild(search);
      const fix = document.createElement('select');
      fix.dataset.field = 'fixVersionId';
      fix.appendChild(optionEl('', '(none)', !data.options.fixVersionId));
      for (const v of data.options.versionOptions) fix.appendChild(optionEl(v.id, v.name, v.id === data.options.fixVersionId));
      addField('Fix Version', fix);
      const affects = document.createElement('select');
      affects.dataset.field = 'affectsVersionId';
      affects.appendChild(optionEl('', '(none — set after creating)', true));
      for (const v of data.options.versionOptions) affects.appendChild(optionEl(v.id, v.name, false));
      addField('Affects Version', affects);
      const labels = document.createElement('input');
      labels.type = 'text'; labels.placeholder = 'e.g. 2.31-post'; labels.dataset.field = 'labels';
      addField('Label', labels);
      bugForms.appendChild(card);
    }
    bugDrafted = true;
  }

  function collectBugTickets() {
    return [...bugForms.querySelectorAll('[data-draft-id]')].map(card => {
      const sections = {};
      for (const ta of card.querySelectorAll('[data-section]')) sections[ta.dataset.section] = ta.value;
      const val = f => card.querySelector(`[data-field="${f}"]`).value;
      return {
        id: card.dataset.draftId,
        summary: val('summary'),
        sections,
        priority: val('priority'),
        assigneeAccountId: val('assigneeAccountId'),
        fixVersionId: val('fixVersionId'),
        affectsVersionId: val('affectsVersionId'),
        labels: val('labels').split(',').map(x => x.trim()).filter(Boolean),
      };
    });
  }

  async function draftBugs(split, btn, idle) {
    if (!current?.key) return;
    btn.disabled = true;
    btn.textContent = 'Drafting...';
    try {
      const res = await fetch('/jira/bug-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: current.key, split }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? 'Could not draft the ticket'); return; }
      renderBugForms(data);
    } catch (e) {
      alert(`Could not reach the server: ${e}`);
    } finally {
      btn.disabled = false;
      btn.textContent = idle;
    }
  }
  bugDraftBtn.addEventListener('click', () => draftBugs(false, bugDraftBtn, 'Draft bug ticket'));
  bugSplitBtn.addEventListener('click', () => draftBugs(true, bugSplitBtn, 'Draft one ticket per failure'));

  let current = null; // { key, testType, testFile, checkItems, params }

  // Always drawn from Load Ticket regardless of ready/not-ready/holdable —
  // per the house Test Case Standard, a QA-executable test case is what
  // JIRA Checker owes every ticket, independent of whether automation can
  // also run against it.
  function renderTestCases(testCases, warning) {
    testCasesList.innerHTML = '';
    if (!testCases || testCases.length === 0) {
      // A failed AI interpretation and "genuinely nothing to draft" used to
      // look identical (empty box, hidden). Surface the warning explicitly
      // so a real failure isn't mistaken for the ticket just being simple.
      if (warning) {
        testCasesBox.hidden = false;
        const p = document.createElement('p');
        p.className = 'test-case-meta';
        p.textContent = `⚠️ ${warning}`;
        testCasesList.appendChild(p);
      } else {
        testCasesBox.hidden = true;
      }
      return;
    }
    testCasesBox.hidden = false;
    for (const tc of testCases) {
      const block = document.createElement('div');
      block.className = 'test-case-block';

      const header = document.createElement('div');
      header.className = 'test-case-block-header';
      const idSpan = document.createElement('span');
      idSpan.className = 'test-case-id';
      idSpan.textContent = tc.testCaseId;
      const titleStrong = document.createElement('strong');
      titleStrong.textContent = tc.title || '(untitled)';
      const autoPill = document.createElement('span');
      autoPill.className = `status-pill ${tc.automatable ? 'passed' : 'running'}`;
      autoPill.textContent = tc.automatable ? 'Automatable' : 'Manual';
      header.append(idSpan, titleStrong, autoPill);
      block.appendChild(header);

      const metaParts = [
        tc.brandGeo && `Brand/GEO: ${tc.brandGeo}`,
        tc.platform && `Platform: ${tc.platform}`,
        tc.environment && `Environment: ${tc.environment}`,
      ].filter(Boolean);
      if (metaParts.length) {
        const meta = document.createElement('p');
        meta.className = 'test-case-meta';
        meta.textContent = metaParts.join(' • ');
        block.appendChild(meta);
      }

      if (tc.requirementReference) {
        const ref = document.createElement('p');
        ref.innerHTML = `<strong>Requirement:</strong> ${tc.requirementReference}`;
        block.appendChild(ref);
      }

      if (tc.preconditions?.length) {
        const p = document.createElement('p');
        p.innerHTML = '<strong>Preconditions:</strong>';
        block.appendChild(p);
        const ul = document.createElement('ul');
        for (const pre of tc.preconditions) {
          const li = document.createElement('li');
          li.textContent = pre;
          ul.appendChild(li);
        }
        block.appendChild(ul);
      }

      if (tc.testData?.length) {
        const p = document.createElement('p');
        p.innerHTML = `<strong>Test data:</strong> ${tc.testData.join(', ')}`;
        block.appendChild(p);
      }

      if (tc.steps?.length) {
        const stepsLabel = document.createElement('p');
        stepsLabel.innerHTML = '<strong>Steps:</strong>';
        block.appendChild(stepsLabel);
        const ol = document.createElement('ol');
        for (const s of tc.steps) {
          const li = document.createElement('li');
          const stepSpan = document.createElement('div');
          stepSpan.textContent = s.step;
          const expSpan = document.createElement('div');
          expSpan.className = 'expected';
          expSpan.textContent = `Expected: ${s.expected}`;
          li.append(stepSpan, expSpan);
          ol.appendChild(li);
        }
        block.appendChild(ol);
      }

      if (tc.notes) {
        const notes = document.createElement('p');
        notes.className = 'test-case-meta';
        notes.textContent = `Notes: ${tc.notes}`;
        block.appendChild(notes);
      }

      testCasesList.appendChild(block);
    }
  }

  // Protocol §2.2 checklist — what can be read straight off the ticket.
  function renderReadiness(items) {
    readinessList.innerHTML = '';
    if (!items || items.length === 0) { readinessBox.hidden = true; return; }
    readinessBox.hidden = false;
    const icon = { ok: '✅', warn: '⚠️', fail: '❌' };
    for (const it of items) {
      const li = document.createElement('li');
      li.textContent = `${icon[it.level] ?? ''} ${it.label} — ${it.detail}`;
      readinessList.appendChild(li);
    }
  }

  // Every comment, in full, collapsed — the QA engineer reads the priors
  // before checking (Post-Check Standard hard rule #1).
  function renderPriors(comments, warning) {
    priorsList.innerHTML = '';
    priorsWarning.hidden = !warning;
    priorsWarning.textContent = warning ? `⚠️ ${warning}` : '';
    if ((!comments || comments.length === 0) && !warning) { priorsBox.hidden = true; return; }
    priorsBox.hidden = false;
    if (!comments || comments.length === 0) return;
    for (const c of comments) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      const firstLine = (c.text || '').split('\n').find(l => l.trim()) ?? '(empty comment)';
      summary.textContent = `${new Date(c.created).toLocaleString()} — ${c.author}: ${firstLine.slice(0, 80)}`;
      const body = document.createElement('pre');
      body.className = 'comment-preview';
      body.textContent = c.text;
      details.append(summary, body);
      priorsList.appendChild(details);
    }
  }

  function renderRetestBanner(retest, samePass) {
    const lines = [];
    if (retest) {
      lines.push(`🔁 This is a ${retest.variant}: ${retest.flaggedIssues.length} issue(s) were flagged in "${retest.priorHeader}". Only those issues are re-checked.`);
    }
    if (samePass) {
      lines.push(`⚠️ This ticket already has a "${samePass.header}" comment from you for this pass — Commit will offer to revise it in place instead of posting a second one.`);
    }
    retestBanner.hidden = lines.length === 0;
    retestText.textContent = lines.join('\n');
  }

  // Re-test: one checkbox per flagged issue. Changing one rebuilds the draft
  // comment and verdict server-side.
  function renderRetestChecklist(retest) {
    retestList.innerHTML = '';
    if (!retest) { retestBox.hidden = true; return; }
    retestBox.hidden = false;
    const boxes = [];
    const sync = async () => {
      try {
        const res = await fetch('/jira/retest/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: current.key, fixed: boxes.map(b => b.checked) }),
        });
        const data = await res.json();
        if (!res.ok) { alert(data.error ?? 'Could not update the re-test'); return; }
        commentPreview.textContent = data.preview;
        resultStatusPill.textContent = data.success ? 'PASS' : 'FAIL';
        resultStatusPill.className = `status-pill ${data.success ? 'passed' : 'failed'}`;
        showBugBox(current.phase, data.success);
      } catch (e) {
        alert(`Could not reach the server: ${e}`);
      }
    };
    retest.flagged.forEach((issue, i) => {
      const label = document.createElement('label');
      label.style.display = 'block';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = retest.fixed[i] === true;
      box.addEventListener('change', sync);
      boxes.push(box);
      label.append(box, ` Fixed — ${issue}`);
      retestList.appendChild(label);
    });
  }

  function hideAll() {
    bugBox.hidden = true;
    retestBanner.hidden = true;
    readinessBox.hidden = true;
    startBox.hidden = true;
    priorsBox.hidden = true;
    retestBox.hidden = true;
    ticketCard.hidden = true;
    testCasesBox.hidden = true;
    notReadyBox.hidden = true;
    clarificationBox.hidden = true;
    readyBox.hidden = true;
    visualReadyBox.hidden = true;
    contentMismatchNote.hidden = true;
    resultCard.hidden = true;
    outcomeCard.hidden = true;
  }

  // Shared by Check and Compare results — both endpoints return the same
  // { success, preview, screenshots, videoFilenames? } shape.
  function renderCheckResult(data, phase) {
    resultCard.hidden = false;
    resultPhasePill.textContent = phaseLabel(phase);
    resultPhasePill.className = `status-pill ${phase === 'post-check' ? 'running' : 'passed'}`;
    resultStatusPill.textContent = data.success ? 'PASS' : 'FAIL';
    resultStatusPill.className = `status-pill ${data.success ? 'passed' : 'failed'}`;
    commentPreview.textContent = data.preview;
    renderRetestChecklist(data.retest);
    showBugBox(phase, data.success);

    evidenceGallery.innerHTML = '';
    for (const shot of data.screenshots ?? []) {
      const figure = document.createElement('figure');
      const img = document.createElement('img');
      img.src = shot.dataUri;
      img.alt = shot.filename;
      img.title = 'Click to open full size in a new tab';
      // A full-page screenshot is tall and narrow — no inline size can show
      // every detail at once. Chrome blocks top-level navigation straight to
      // a data: URI, so convert to a blob: URL first rather than a plain
      // <a href> to the data URI.
      img.addEventListener('click', () => {
        fetch(shot.dataUri)
          .then(r => r.blob())
          .then(blob => window.open(URL.createObjectURL(blob), '_blank'));
      });
      const caption = document.createElement('figcaption');
      caption.textContent = shot.filename;
      figure.appendChild(img);
      figure.appendChild(caption);
      evidenceGallery.appendChild(figure);
    }

    // Why a bullet has no box or no screenshot (element not found, page blocked).
    const warningNote = document.getElementById('jira-evidence-warnings');
    if (warningNote) {
      const lines = data.evidenceWarnings ?? [];
      warningNote.hidden = lines.length === 0;
      warningNote.textContent = lines.length ? `Screenshot notes — ${lines.join(' ')}` : '';
    }

    if (data.videoFilenames?.length) {
      videoNote.hidden = false;
      videoNote.textContent = `${data.videoFilenames.length} video(s) recorded (${data.videoFilenames.join(', ')}) — will be attached and linked in the comment on Commit.`;
    } else {
      videoNote.hidden = true;
    }
    emit('jira:checked', { data, phase, current });
  }

  // The review page (jira-review.js) drives this script: it calls
  // window.JiraChecker.load/runCheck/commit and listens for the jira:* events
  // below, so none of the checking logic is duplicated in the new UI.
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

  async function loadTicket(rawKey, geo, answers) {
    const key = String(rawKey ?? '').trim().toUpperCase();
    if (!key) return;
    hideAll();
    loadBtn.disabled = true;
    loadBtn.textContent = 'Loading...';
    let loaded = null;
    let loadError = null;
    try {
      const res = await fetch(`/jira/ticket?key=${encodeURIComponent(key)}${geo ? `&geo=${encodeURIComponent(geo)}` : ''}${answers && answers.length ? `&answers=${encodeURIComponent(JSON.stringify(answers))}` : ''}`);
      const data = await res.json();
      if (!res.ok) {
        loadError = { key, status: res.status, error: data.error ?? 'Failed to load ticket' };
        return;
      }
      loaded = data;

      ticketCard.hidden = false;
      ticketTitle.textContent = `${data.key} — ${data.summary}`;
      ticketStatusPill.textContent = data.status;
      ticketStatusPill.className = 'status-pill';
      renderTestCases(data.testCases, data.testCasesWarning);
      renderPriors(data.priorComments, data.priorWarning);
      renderReadiness(data.readiness);
      renderRetestBanner(data.retest, data.samePass);

      if (!data.ready) {
        notReadyBox.hidden = false;
        notReadyReason.textContent = data.reason;
        if (data.holdable && data.clarificationComment) {
          clarificationBox.hidden = false;
          clarificationText.textContent = data.clarificationComment;
          current = { key, comment: data.clarificationComment };
        }
        return;
      }

      if (data.mode === 'visual') {
        visualReadyBox.hidden = false;
        visualPhaseEl.textContent = phaseLabel(data.phase);
        visualPhaseEl.className = `status-pill ${data.phase === 'post-check' ? 'running' : 'passed'}`;
        describeVisualCheck(data.visualCheck);
        visualCheckItemsList.innerHTML = '';
        for (const item of data.checkItems.length ? data.checkItems : ['Visual/content check']) {
          const li = document.createElement('li');
          li.textContent = item;
          visualCheckItemsList.appendChild(li);
        }
        current = {
          key,
          kind: 'visual',
          phase: data.phase,
          checkItems: data.checkItems,
          scopePages: data.scopePages,
          visualCheck: data.visualCheck,
          geo: data.params?.GEO,
          requiredPlatforms: data.requiredPlatforms,
          retest: data.retest ? { flagged: data.retest.flaggedIssues } : undefined,
        };
        return;
      }

      readyBox.hidden = false;
      phaseEl.textContent = phaseLabel(data.phase);
      phaseEl.className = `status-pill ${data.phase === 'post-check' ? 'running' : 'passed'}`;
      testTypeEl.textContent = data.testType;
      confidenceEl.textContent = data.confidence === 'low' ? 'Low confidence — verify' : 'High confidence';
      confidenceEl.className = `status-pill ${data.confidence === 'low' ? 'running' : 'passed'}`;
      checkItemsList.innerHTML = '';
      for (const item of data.checkItems.length ? data.checkItems : [`${data.testType} flow`]) {
        const li = document.createElement('li');
        li.textContent = item;
        checkItemsList.appendChild(li);
      }
      current = {
        key,
        kind: 'playwright',
        phase: data.phase,
        testType: data.testType,
        testFile: data.testFile,
        checkItems: data.checkItems,
        scopePages: data.scopePages,
        evidencePlan: data.evidencePlan,
        params: data.params,
        requiredPlatforms: data.requiredPlatforms,
        retest: data.retest ? { flagged: data.retest.flaggedIssues } : undefined,
      };

      if (data.visualCheckRecommended && data.visualCheck) {
        contentMismatchNote.hidden = false;
        contentMismatchNote.dataset.visualCheck = JSON.stringify(data.visualCheck);
        const label = contentMismatchNote.querySelector('p');
        if (label) {
          label.innerHTML = data.visualCheck.kind === 'asset-vs-site'
            ? '&#9888;&#65039; This also reads like a <strong>new/changed asset</strong> ticket &mdash; a functional check may not verify the asset itself.'
            : '&#9888;&#65039; This also reads like a <strong>QA vs Production content mismatch</strong> &mdash; a functional check may not catch it.';
        }
      } else {
        contentMismatchNote.hidden = true;
      }
    } catch (e) {
      loadError = { key, status: 0, error: `Could not reach the server: ${e}` };
    } finally {
      loadBtn.disabled = false;
      loadBtn.textContent = 'Load ticket';
      if (loadError) emit('jira:loaderror', loadError);
      else if (loaded) {
        emit('jira:loaded', { data: loaded, current });
      }
    }
  }

  holdBtn.addEventListener('click', async () => {
    if (!current?.key || !current?.comment) return;
    holdBtn.disabled = true;
    holdBtn.textContent = 'Posting...';
    try {
      const res = await fetch('/jira/hold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: current.key, comment: current.comment }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? 'Failed to put ticket on hold');
        return;
      }
      outcomeCard.hidden = false;
      outcomeText.textContent = `${current.key} — clarification comment posted, ticket moved to On Hold.`;
    } catch (e) {
      alert(`Could not reach the server: ${e}`);
    } finally {
      holdBtn.disabled = false;
      holdBtn.textContent = 'Commit — Post & Put On Hold';
    }
  });

  // ── Start checks panel: shows what is being checked and how each check came out ──
  const START_ICON = { working: '⏳', ok: '✅', warn: '⚠️', fail: '❌' };
  const START_WORD = { working: 'Checking', ok: 'Done', warn: 'Needs confirmation', fail: 'Problem' };
  function renderStartChecks(rows) {
    startList.innerHTML = '';
    for (const r of rows) {
      const li = document.createElement('li');
      li.textContent = `${START_ICON[r.level]} ${r.label} — ${START_WORD[r.level]}: ${r.text}`;
      startList.appendChild(li);
    }
    startBox.hidden = false;
  }
  const vpnRow = v => ({ label: 'VPN / GEO', level: v.status === 'confirmed' ? 'ok' : v.status === 'mismatch' ? 'fail' : 'warn', text: v.message });
  const statusRow = i => ({ label: 'Ticket status', level: i.plan.action === 'ask' ? 'fail' : 'ok', text: `${i.status}. ${i.plan.message}` });
  const startGeo = () => current?.params?.GEO ?? current?.geo ?? '';
  const startPlatforms = () => (current?.requiredPlatforms ?? ['desktop']).map(p => (p === 'mobile' ? 'Mobile' : 'Desktop')).join(' and ');
  const checkPhase = () => (current?.phase === 'post-check' ? 'post-check' : 'pre-check');

  async function fetchVpn() {
    try {
      const res = await fetch(`/jira/vpn-check?geo=${encodeURIComponent(startGeo())}`);
      return await res.json();
    } catch {
      return { status: 'needs-confirmation', message: 'Could not run the VPN check. Confirm the VPN by hand.' };
    }
  }
  async function fetchPlan() {
    try {
      const res = await fetch(`/jira/start-qa/plan?key=${encodeURIComponent(current.key)}&phase=${checkPhase()}`);
      const data = await res.json();
      return res.ok ? data : null;
    } catch { return null; }
  }

  // Runs when a ticket loads (and on "Check again"): each line says what it is
  // working on, then settles on Done, Needs confirmation or Problem.
  async function runStartChecks() {
    if (!current?.key) return;
    const fixed = [
      { label: 'Viewport', level: 'ok', text: `${startPlatforms()} — the checker sets the viewport itself when it runs.` },
      { label: 'Assets', level: 'warn', text: 'Figma, content document and Dropbox links — confirm they are present and open when you press Check.' },
    ];
    let rows = [{ label: 'Ticket status', level: 'working', text: 'reading the status of the ticket…' }, { label: 'VPN / GEO', level: 'working', text: `checking where your connection appears to be (needs ${startGeo() || 'the GEO on the ticket'})…` }, ...fixed];
    renderStartChecks(rows);
    startRecheckBtn.disabled = true;
    const key = current.key;
    const [plan, vpn] = await Promise.all([
      fetchPlan().then(p => { if (current?.key === key) { rows[0] = p ? statusRow(p) : { label: 'Ticket status', level: 'warn', text: 'could not read the status.' }; renderStartChecks(rows); } return p; }),
      fetchVpn().then(v => { if (current?.key === key) { rows[1] = vpnRow(v); renderStartChecks(rows); } return v; }),
    ]);
    startRecheckBtn.disabled = false;
    return { plan, vpn };
  }
  startRecheckBtn.addEventListener('click', () => runStartChecks());

  // The readiness gate (Intake Workflow 4.2). Before the pass starts the QA PIC
  // confirms the VPN/GEO, the viewport and the assets; confirming IS the approval
  // for the one automatic move (Ready For QA -> In Review, or Approved -> Post
  // Release QA). Asked once per loaded ticket. Returns false to stop the pass.
  // The Review page asks for this confirmation itself, on the page, before it starts
  // the check (a browser can block the pop-up below); then this is set for one run.
  let startPreConfirmed = false;
  async function startGate() {
    const preConfirmed = startPreConfirmed; startPreConfirmed = false;
    if (!current?.key || current.startConfirmed) return true;
    let info;
    try {
      const res = await fetch(`/jira/start-qa/plan?key=${encodeURIComponent(current.key)}&phase=${current.phase === 'post-check' ? 'post-check' : 'pre-check'}`);
      info = await res.json();
      if (!res.ok) { alert((info.error ?? 'Could not read the ticket') + '\n\nNothing was changed.'); return false; }
    } catch (e) {
      alert(`Could not reach the server: ${e}`);
      return false;
    }
    // The VPN is looked up again right now: an earlier "done" can go stale.
    const vpn = await fetchVpn();
    const vpnLine = vpn.status === 'confirmed' ? `  [x] VPN: ${vpn.message}` : `  [ ] VPN needs your confirmation: ${vpn.message}`;
    if (vpn.status === 'mismatch') {
      renderStartChecks([{ label: 'Ticket status', level: info.plan.action === 'ask' ? 'fail' : 'ok', text: `${info.status}. ${info.plan.message}` }, vpnRow(vpn)]);
      alert(`The pass was not started.\n\n${vpn.message}\n\nNothing was changed. Switch the VPN and press Check again.`);
      return false;
    }
    const lines = [
      `Before starting ${current.key} (${info.status}):`,
      '',
      vpnLine,
      `  [ ] ${startPlatforms()} viewport — the checker sets it itself`,
      '  [ ] Figma / content document / Dropbox links on the ticket are present and open',
      '',
      info.plan.message,
    ];
    if (info.plan.action === 'ask') { alert(lines.join('\n')); return false; }
    if (info.writeBlocked && info.plan.action === 'move') lines.push('', '(Staging: Jira writes are blocked, so the ticket will not really be moved.)');
    lines.push('', 'OK = everything above is in place, start. Cancel = do not start.');
    if (!preConfirmed && !confirm(lines.join('\n'))) return false;
    try {
      const res = await fetch('/jira/start-qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: current.key, phase: current.phase === 'post-check' ? 'post-check' : 'pre-check' }),
      });
      const data = await res.json();
      if (!res.ok) { alert((data.error ?? 'Could not start') + '\n\nThe pass was not started.'); return false; }
      current.startConfirmed = true;
      if (data.moved || data.blocked) emit('jira:started', { key: current.key, message: data.message });
    } catch (e) {
      alert(`Could not reach the server: ${e}`);
      return false;
    }
    return true;
  }

  checkBtn.addEventListener('click', async () => {
    if (!current?.key) return;
    if (!(await startGate())) { emit('jira:checkerror', { key: current?.key, error: 'The pass was not started (the readiness checklist was not confirmed or the ticket could not be started). Nothing was changed.' }); return; }
    resultCard.hidden = true;
    checkBtn.disabled = true;
    checkBtn.textContent = 'Running...';
    emit('jira:checkstart', { key: current.key, kind: 'check' });
    let failure = null;
    try {
      const res = await fetch('/jira/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(current),
      });
      const data = await res.json();
      if (!res.ok) {
        failure = data.error ?? 'Check failed';
        return;
      }
      renderCheckResult(data, current.phase);
    } catch (e) {
      failure = `Could not reach the server: ${e}`;
    } finally {
      checkBtn.disabled = false;
      checkBtn.textContent = '▶ Check';
      if (failure) emit('jira:checkerror', { key: current?.key, error: failure });
    }
  });

  async function runCompare(payload, btn, idleLabel) {
    resultCard.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Comparing...';
    emit('jira:checkstart', { key: payload.key, kind: 'compare' });
    let failure = null;
    try {
      const res = await fetch('/jira/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        failure = data.error ?? 'Compare failed';
        return;
      }
      renderCheckResult(data, payload.phase);
    } catch (e) {
      failure = `Could not reach the server: ${e}`;
    } finally {
      btn.disabled = false;
      btn.textContent = idleLabel;
      if (failure) emit('jira:checkerror', { key: payload.key, error: failure });
    }
  }

  compareBtn.addEventListener('click', async () => {
    if (!current?.key) return;
    if (!(await startGate())) { emit('jira:checkerror', { key: current?.key, error: 'The pass was not started (the readiness checklist was not confirmed or the ticket could not be started). Nothing was changed.' }); return; }
    runCompare(current, compareBtn, '▶ Compare');
  });

  compareAltBtn.addEventListener('click', () => {
    if (!current?.key) return;
    runCompare({
      key: current.key,
      phase: current.phase,
      checkItems: current.checkItems,
      scopePages: current.scopePages,
      visualCheck: JSON.parse(contentMismatchNote.dataset.visualCheck),
      geo: current.params?.GEO,
      retest: current.retest,
    }, compareAltBtn, '▶ Compare instead');
  });

  cancelBtn.addEventListener('click', async () => {
    if (!current?.key) return;
    resultCard.hidden = true;
    try {
      await fetch('/jira/check/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: current.key }),
      });
    } catch { /* best-effort — hiding the card is what actually matters to the user */ }
  });

  commitBtn.addEventListener('click', async () => {
    if (!current?.key) return;
    commitBtn.disabled = true;
    commitBtn.textContent = 'Posting...';
    try {
      // Post-check FAIL: the new bug ticket(s) go in the same approval as the
      // comment and the closure — or the person says they will file by hand.
      const needTickets = !bugBox.hidden;
      if (needTickets && !bugSkip.checked && !bugDrafted) {
        alert('This post-check found issues. Draft the new bug ticket(s) first, or tick "I\'ll file the new ticket(s) by hand".');
        return;
      }
      // Pre-check FAIL: the ticket goes back to a developer, and the person is
      // always asked who (Ophir Oren is the default). Cancel = assign nobody.
      let handTo = null;
      if (current.phase === 'pre-check' && resultStatusPill.textContent === 'FAIL') {
        try {
          const dev = await (await fetch('/jira/developers')).json();
          const list = dev.options ?? [];
          if (list.length) {
            const lines = list.map((u, i) => `${i + 1} = ${u.displayName}${i === 0 ? ' (default)' : ''}`).join('\n');
            const answer = prompt(`This pre-check failed, so the ticket goes back to Reopened.\nWho should it be assigned to?\n\n${lines}\n0 = nobody, I'll assign it myself\n\nType a number:`, '1');
            if (answer === null) return;
            const chosen = list[Number(answer) - 1];
            if (chosen) handTo = chosen;
          }
        } catch { /* the list is a convenience — without it nobody is assigned and a warning says so */ }
      }
      const post = reviseExisting => fetch('/jira/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: current.key,
          reviseExisting,
          ...(handTo ? { assignTo: handTo.accountId, assignToName: handTo.displayName } : {}),
          ...(needTickets ? (bugSkip.checked ? { skipTickets: true } : { tickets: collectBugTickets() }) : {}),
        }),
      });
      let res = await post(false);
      let data = await res.json();
      // One QA comment per pass: offer to revise the existing one in place
      // rather than posting a second (Post-Check Standard hard rule #4).
      if (res.status === 409 && data.duplicate) {
        if (!confirm(`${data.error}\n\nOK = revise the existing comment (ticket status is left unchanged).\nCancel = post nothing.`)) return;
        res = await post(true);
        data = await res.json();
      }
      if (!res.ok) {
        alert((data.error ?? 'Commit failed') + (data.problems?.length ? `\n\n${data.problems.join('\n')}` : ''));
        return;
      }
      outcomeCard.hidden = false;
      let msg = data.revised
        ? `${current.key} — existing comment revised in place.`
        : `${current.key} — comment posted, ticket transitioned to ${data.status}.`;
      if (data.tickets?.length) msg += `\n\nNew bug ticket(s): ${data.tickets.map(t => t.key).join(', ')}`;
      if (data.warnings?.length) msg += `\n\nWarnings:\n${data.warnings.join('\n')}`;
      outcomeText.textContent = msg;
      emit('jira:committed', { key: current.key, message: msg, data });
    } catch (e) {
      alert(`Could not reach the server: ${e}`);
    } finally {
      commitBtn.disabled = false;
      commitBtn.textContent = 'Commit — Post Comment & Update Status';
    }
  });

  window.JiraChecker = {
    load: loadTicket,
    // Runs the status and VPN start checks now (fresh, when the checker is started): { plan, vpn }.
    startChecks: () => runStartChecks(),
    // Runs whichever check suits the loaded ticket (functional spec or visual compare).
    runCheck(opts) {
      if (!current?.key) return false;
      startPreConfirmed = Boolean(opts && opts.confirmed);
      // A ticket with several markets: the server folds each market into the one comment.
      current.market = opts && opts.market ? String(opts.market) : undefined;
      current.accumulate = Boolean(opts && opts.accumulate);
      (current.kind === 'visual' ? compareBtn : checkBtn).click();
      return true;
    },
    commit() { commitBtn.click(); },
    getCurrent: () => current,
  };
})();

// ── OneDrive Storage (Dashboard) ───────────────────────────────────────
// Lists runs whose screenshots and videos are past the keep rule, and the
// "Safe to delete" button removes only those pictures and videos (the
// results stay). The server works the list out again before deleting.
const storageCheckBtn = document.getElementById('storage-check-btn');
const storageResult = document.getElementById('storage-result');
const fmtMb = b => `${(b / 1024 / 1024).toFixed(1)} MB`;

async function checkStorage() {
  storageCheckBtn.disabled = true;
  storageResult.innerHTML = '<p class="runs-empty">Checking&hellip;</p>';
  try {
    const res = await fetch('/storage');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not check storage.');
    const where = data.staging ? '<p class="storage-note">STAGING: this is the staging copy\'s own test folder, not the shared OneDrive folder.</p>' : '';
    const pinned = data.pinned.length ? `<p class="storage-note">Pinned (never deleted): ${data.pinned.map(escapeHtml).join(', ')}</p>` : '';
    if (data.toClean.length === 0) {
      storageResult.innerHTML = `${where}<p class="storage-note">Nothing to delete. All ${data.totalRuns} runs are within the keep rule.</p>${pinned}`;
      return;
    }
    const total = data.toClean.reduce((n, r) => n + r.bytes, 0);
    const rows = data.toClean.map(r => `<tr><td>${escapeHtml(r.brand)}</td><td>${escapeHtml(r.geo)}</td><td>${escapeHtml(r.date)}${r.run ? ` ${escapeHtml(r.run.replace(/-/g, ':'))}` : ''}</td><td>${r.age} days</td><td>${r.files}</td><td>${fmtMb(r.bytes)}</td></tr>`).join('');
    storageResult.innerHTML = `${where}
      <div class="runs-table-wrap"><table class="runs-table storage-table">
        <thead><tr><th>Brand</th><th>Country</th><th>Run date</th><th>Age</th><th>Pictures &amp; videos</th><th>Size</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="storage-note">${data.toClean.length} run(s), ${fmtMb(total)} in total.</p>
      ${pinned}
      <button id="storage-clean-btn" class="action-btn action-btn-primary storage-btn">Safe to delete</button>`;
    document.getElementById('storage-clean-btn').addEventListener('click', () => cleanStorage(data.toClean, total));
  } catch (err) {
    storageResult.innerHTML = `<p class="storage-note storage-error">${escapeHtml(err.message)}</p>`;
  } finally {
    storageCheckBtn.disabled = false;
  }
}

async function cleanStorage(runs, total) {
  if (!confirm(`Delete the screenshots and videos of ${runs.length} run(s) (${fmtMb(total)}) from OneDrive?\n\nTheir results stay and still show on the results page. This can't be undone from here (OneDrive's recycle bin keeps deleted files for a while).`)) return;
  const btn = document.getElementById('storage-clean-btn');
  btn.disabled = true;
  try {
    const res = await fetch('/storage/clean', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys: runs.map(r => r.key) }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Delete failed.');
    const failed = data.failed.length ? ` ${data.failed.length} file(s) could not be deleted.` : '';
    storageResult.innerHTML = `<p class="storage-note">Deleted ${data.files} pictures and videos from ${data.runs} run(s), freed ${fmtMb(data.bytes)}.${failed}${data.staging ? ' (STAGING test folder only.)' : ''}</p>`;
  } catch (err) {
    storageResult.innerHTML = `<p class="storage-note storage-error">${escapeHtml(err.message)}</p>`;
  }
}

storageCheckBtn?.addEventListener('click', checkStorage);
