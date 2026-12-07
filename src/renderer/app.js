'use strict';
/* Zudo renderer — vanilla JS SPA. Talks to main via window.zudo (preload). */

const Z = window.zudo;

// ---------- tiny helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, children = []) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v);
  }
  (Array.isArray(children) ? children : [children]).forEach(c => {
    if (c == null || c === false) return;
    n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return n;
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const fmtTime = (t) => t ? new Date(t).toLocaleString() : '—';
const fmtAgo = (t) => { if (!t) return '—'; const s = Math.round((Date.now() - t) / 1000); if (s < 60) return s + 's ago'; if (s < 3600) return Math.round(s / 60) + 'm ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago'; return Math.round(s / 86400) + 'd ago'; };

// ---------- icons (inline SVG, 24x24 stroke) ----------
const I = {
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM13 3v6h8V3zM3 21h8v-6H3z"/>',
  radar: '<circle cx="12" cy="12" r="9"/><path d="M12 12l6-3M12 12v-6"/><circle cx="12" cy="12" r="3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0v-.1A1.6 1.6 0 0 0 7 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1a2 2 0 0 1 0-4h.1A1.6 1.6 0 0 0 2.6 7a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H7a1.6 1.6 0 0 0 1-1.5V1a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V7a1.6 1.6 0 0 0 1.5 1H23a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  play: '<path d="M6 4l14 8-14 8z"/>',
  shield: '<path d="M12 2l8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  alert: '<path d="M12 2L2 20h20z"/><path d="M12 9v5M12 17h.01"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  sparkle: '<path d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
  external: '<path d="M14 3h7v7M21 3l-9 9M5 5h5M5 5v14h14v-5"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8"/>',
  wand: '<path d="M15 4V2M15 10V8M11 6H9M21 6h-2M18 9l1.5 1.5M18 3l1.5-1.5M4 20l9-9M12.5 6.5L17 11"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>'
};
function icon(name, cls = 'ico') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[name] || ''}</svg>`;
}

// ---------- state ----------
const state = {
  info: null, catalog: null, settings: null,
  targets: [], activeTarget: null,
  view: 'dashboard',
  scans: [], findings: []
};

const CAT_ICON = { recon: 'radar', scan: 'search', exploit: 'bolt', post: 'lock', analyse: 'chart', report: 'doc' };

// ---------- toast / modal ----------
function toast(msg, kind = '') {
  const t = el('div', { class: 'toast ' + kind, text: msg });
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 250); }, 3400);
}
function openModal(node) { const b = $('#modalBackdrop'); $('#modal').replaceChildren(node); b.hidden = false; }
function closeModal() { $('#modalBackdrop').hidden = true; }
$('#modalBackdrop').addEventListener('click', (e) => { if (e.target.id === 'modalBackdrop') closeModal(); });

// ---------- markdown (minimal, safe) ----------
function md(src) {
  let h = esc(src);
  h = h.replace(/```([\s\S]*?)```/g, (_, c) => `<pre>${c.replace(/^\n/, '')}</pre>`);
  h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  h = h.replace(/^### (.*)$/gm, '<h3>$1</h3>').replace(/^## (.*)$/gm, '<h2>$1</h2>').replace(/^# (.*)$/gm, '<h2>$1</h2>');
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/^\s*[-*] (.*)$/gm, '<li>$1</li>').replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>');
  h = h.replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
  return h;
}

// ================= LEFT SCROLLBAR =================
function setupLeftScrollbar() {
  const view = $('#view'), track = $('#lscrollTrack'), thumb = $('#lscrollThumb'),
        up = $('#lscrollUp'), down = $('#lscrollDown'), bar = $('#lscroll');
  if (!view || !track || !thumb) return;

  function update() {
    const sh = view.scrollHeight, ch = view.clientHeight;
    if (sh <= ch + 2) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const trackH = track.clientHeight;
    const thumbH = Math.max(28, Math.round(trackH * ch / sh));
    const maxTop = trackH - thumbH;
    const frac = view.scrollTop / (sh - ch);
    thumb.style.height = thumbH + 'px';
    thumb.style.top = Math.round(maxTop * frac) + 'px';
  }
  Z._updateLScroll = update;

  const step = () => Math.max(60, view.clientHeight * 0.85);
  up.addEventListener('click', () => view.scrollBy({ top: -step(), behavior: 'smooth' }));
  down.addEventListener('click', () => view.scrollBy({ top: step(), behavior: 'smooth' }));
  view.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);

  // click on track to page toward the click
  track.addEventListener('mousedown', (e) => {
    if (e.target === thumb) return;
    const r = track.getBoundingClientRect();
    view.scrollBy({ top: (e.clientY < r.top + thumb.offsetTop ? -1 : 1) * view.clientHeight * 0.9, behavior: 'smooth' });
  });

  // drag the thumb
  let drag = null;
  thumb.addEventListener('mousedown', (e) => {
    e.preventDefault();
    drag = { y: e.clientY, top: thumb.offsetTop };
    document.body.style.cursor = 'grabbing';
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const trackH = track.clientHeight, thumbH = thumb.offsetHeight, maxTop = trackH - thumbH;
    const newTop = Math.min(maxTop, Math.max(0, drag.top + (e.clientY - drag.y)));
    const sh = view.scrollHeight, ch = view.clientHeight;
    view.scrollTop = (newTop / maxTop) * (sh - ch);
  });
  window.addEventListener('mouseup', () => { if (drag) { drag = null; document.body.style.cursor = ''; } });

  // keep in sync when the view's content changes
  new MutationObserver(update).observe(view, { childList: true, subtree: true });
  update();
}

// ================= INIT =================
async function init() {
  state.info = await Z.info();
  state.catalog = await Z.catalog();
  state.settings = await Z.settings.get();
  state.targets = await Z.auth.list();
  state.activeTarget = state.targets.length ? state.targets[state.targets.length - 1].target : null;
  $('#sideVer').textContent = `v${state.info.version} • ${state.info.platform}`;

  buildNav();
  updateToolStatus();
  updateTargetPill();
  setupLeftScrollbar();

  $('#changeTargetBtn').addEventListener('click', openTargetManager);

  // streaming listeners
  Z.scan.onStarted(onScanStarted);
  Z.scan.onData(onScanData);
  Z.scan.onDone(onScanDone);

  // auto-update
  Z.update.onStatus(onUpdateStatus);
  try { state.update = await Z.update.state(); onUpdateStatus(state.update); } catch (_) {}

  navigate('dashboard');

  // first-run setup wizard
  try {
    const setup = await Z.setup.state();
    if (setup.firstRun) openWizard();
  } catch (_) {}
}

function buildNav() {
  const items = [
    { id: 'dashboard', name: 'Dashboard', icon: 'dashboard' },
    ...state.catalog.categories.map(c => ({ id: c.id, name: c.name, icon: CAT_ICON[c.id] || 'search', cat: true })),
    { id: 'ai', name: 'AI Assistant', icon: 'chat' },
    { id: 'settings', name: 'Settings', icon: 'gear' }
  ];
  const nav = $('#nav');
  nav.replaceChildren(...items.map(it => {
    const count = it.cat ? state.catalog.tools.filter(t => t.category === it.id).length : null;
    return el('button', { class: 'nav-item', 'data-id': it.id, onclick: () => navigate(it.id) }, [
      el('span', { class: 'ico', html: icon(it.icon) }),
      el('span', { text: it.name }),
      count != null ? el('span', { class: 'count', text: String(count) }) : null
    ]);
  }));
}

function updateToolStatus() {
  const total = state.catalog.tools.length;
  const ready = state.catalog.tools.filter(t => t.installed).length;
  const s = $('#sideStatus');
  s.className = 'side-status ' + (ready === 0 ? 'warn' : 'ok');
  $('#sideStatusText').textContent = `${ready}/${total} tools ready`;
}

function updateTargetPill() {
  $('#tpValue').textContent = state.activeTarget || 'none set';
  const badge = $('#tpBadge');
  if (state.activeTarget) { badge.textContent = 'Authorized'; badge.className = 'tp-badge ok'; }
  else { badge.textContent = '—'; badge.className = 'tp-badge'; }
}

function navigate(id) {
  state.view = id;
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.id === id));
  const titles = { dashboard: 'Dashboard', ai: 'AI Assistant', settings: 'Settings' };
  const cat = state.catalog.categories.find(c => c.id === id);
  $('#viewTitle').textContent = titles[id] || (cat ? cat.name : id);
  render();
}

// ================= ROUTER =================
async function render() {
  const v = $('#view');
  v.replaceChildren(el('div', { class: 'empty', html: '<span class="spin"></span>' }));
  const id = state.view;
  if (id === 'dashboard') return renderDashboard(v);
  if (id === 'ai') return renderAI(v);
  if (id === 'settings') return renderSettings(v);
  if (id === 'post') return renderPostExploit(v);
  if (id === 'analyse') return renderAnalyse(v);
  if (id === 'report') return renderReport(v);
  return renderCategory(v, id);
}

// ================= DASHBOARD =================
async function renderDashboard(v) {
  state.scans = await Z.scans.list();
  state.findings = await Z.findings.get();
  const ready = state.catalog.tools.filter(t => t.installed).length;

  const hero = el('div', { class: 'hero' }, [
    el('div', { class: 'card glass hero-main' }, [
      el('img', { class: 'hero-dragon', src: '../assets/dragon-icon.png', alt: '' }),
      el('h1', { text: 'Test your own defenses.' }),
      el('p', { text: 'Zudo orchestrates industry-standard security tools against the websites and software you own — recon, scanning, validation and reporting, with an AI assistant to explain every finding.' }),
      el('div', {}, [
        el('button', { class: 'btn btn-primary', html: icon('play') + ' Start a scan', onclick: () => navigate('scan') })
      ])
    ]),
    el('div', { class: 'stat-tiles' }, [
      tile('shield', ready + '/' + state.catalog.tools.length, 'Tools ready'),
      tile('search', String(state.scans.length), 'Scans run'),
      tile('alert', String(state.findings.length), 'Findings'),
      tile('target', String(state.targets.length), 'Authorized targets')
    ])
  ]);

  // category grid
  const catGrid = el('div', { class: 'grid cards' }, state.catalog.categories.map(c => {
    const tools = state.catalog.tools.filter(t => t.category === c.id);
    const inst = tools.filter(t => t.installed).length;
    return el('button', { class: 'card tool', style: 'text-align:left', onclick: () => navigate(c.id) }, [
      el('div', { class: 'th' }, [
        el('span', { class: 'ic', style: 'width:34px;height:34px;border-radius:9px;background:linear-gradient(180deg,var(--accent),var(--accent-2));display:grid;place-items:center', html: icon(CAT_ICON[c.id]) }),
        el('span', { class: 'badge installed', text: inst + '/' + tools.length })
      ]),
      el('div', { class: 'tname', text: c.name }),
      el('div', { class: 'tdesc', text: c.blurb })
    ]);
  }));

  // recent scans
  const recent = state.scans.slice(0, 6);
  const recentNode = recent.length
    ? el('table', { class: 'table' }, [
      el('thead', {}, el('tr', {}, [th('Tool'), th('Target'), th('When'), th('Exit'), th('')])),
      el('tbody', {}, recent.map(s => el('tr', {}, [
        td(s.toolName), td(s.target), td(fmtAgo(s.startedAt)),
        td(s.code === 0 ? '✓ 0' : String(s.code)),
        el('td', {}, el('div', { class: 'row-actions' }, [
          el('button', { class: 'btn btn-sm', text: 'View', onclick: () => viewScan(s.id) })
        ]))
      ])))
    ])
    : el('div', { class: 'empty', html: icon('search', 'ico') + '<div>No scans yet. Set a target and run your first scan.</div>' });

  v.replaceChildren(
    hero,
    sectionHeader('Categories', 'Tools organized by phase of an engagement'),
    catGrid,
    el('div', { style: 'height:22px' }),
    sectionHeader('Recent scans', recent.length ? 'Your latest activity' : ''),
    el('div', { class: 'card' }, recentNode)
  );
}
function tile(ic, num, lbl) {
  return el('div', { class: 'tile' }, [
    el('div', { class: 'ic', html: icon(ic) }),
    el('div', { class: 'num', text: num }),
    el('div', { class: 'lbl', text: lbl })
  ]);
}
function sectionHeader(title, sub) {
  return el('div', { class: 'section-h' }, [el('h2', { text: title }), sub ? el('div', { class: 'sub', text: sub }) : null]);
}
const th = (t) => el('th', { text: t });
const td = (t) => el('td', { text: t });

// ================= CATEGORY (recon/scan/exploit) =================
function renderCategory(v, catId) {
  const cat = state.catalog.categories.find(c => c.id === catId);
  const tools = state.catalog.tools.filter(t => t.category === catId);
  const nodes = [];

  if (catId === 'exploit') {
    nodes.push(el('div', { class: 'banner' }, [
      el('span', { class: 'ico', html: icon('alert') }),
      el('div', { html: '<strong>Authorized validation only.</strong> These tools actively attempt to exploit weaknesses. Only run them against systems you own or have explicit written permission to test. Zudo requires you to confirm ownership of each target.' })
    ]));
  } else {
    nodes.push(el('div', { class: 'banner info' }, [
      el('span', { class: 'ico', html: icon('shield') }),
      el('div', { text: cat.blurb + ' Every scan runs only against targets you confirm you own or are authorized to test.' })
    ]));
  }

  const grid = el('div', { class: 'grid cards' }, tools.map(t => el('div', { class: 'card tool' }, [
    el('div', { class: 'th' }, [
      el('div', { class: 'tname', text: t.name }),
      el('span', { class: 'badge ' + (t.installed ? 'installed' : 'missing'), text: t.installed ? 'Installed' : 'Not found' })
    ]),
    el('div', { class: 'tdesc', text: t.desc }),
    el('div', { class: 'trow' }, [
      el('span', { class: 'badge risk-' + t.risk, text: t.risk }),
      el('a', { class: 'risk-note', href: '#', onclick: (e) => { e.preventDefault(); Z.openExternal(t.docs); }, html: 'docs ' + icon('external', 'ico').replace('ico', 'ico" style="width:11px;height:11px;display:inline') })
    ]),
    el('div', { style: 'margin-top:4px' },
      t.installed
        ? el('button', { class: 'btn btn-primary btn-sm', html: icon('play') + ' Run', onclick: () => openRun(t) })
        : el('button', { class: 'btn btn-sm', text: 'How to install', onclick: () => showInstall(t) })
    )
  ])));

  nodes.push(grid);
  v.replaceChildren(...nodes);
}

function showInstall(t) {
  openModal(el('div', {}, [
    el('h3', { text: 'Install ' + t.name }),
    el('p', { class: 'muted', text: 'Zudo orchestrates this external tool. Install it, then re-check tools in Settings.' }),
    el('div', { class: 'field' }, [
      el('label', { text: 'Suggested command (' + state.info.platformKey + ')' }),
      el('input', { class: 'input mono', value: t.install || 'See documentation', readonly: true, onclick: (e) => e.target.select() })
    ]),
    el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn btn-ghost', text: 'Open docs', onclick: () => Z.openExternal(t.docs) }),
      el('button', { class: 'btn btn-primary', text: 'Done', onclick: closeModal })
    ])
  ]));
}

// ================= RUN PANEL =================
const runCtx = { runId: null, running: false, bodyEl: null };

function openRun(tool) {
  // ensure a target is set & authorized
  if (!state.activeTarget) { openTargetManager(tool); return; }
  const v = $('#view');
  $('#viewTitle').textContent = 'Run · ' + tool.name;

  const opts = {};
  (tool.options || []).forEach(o => { opts[o.key] = o.default; });
  const extraVal = { v: '' };

  const form = el('div', { class: 'run-form' }, [
    el('h3', { text: tool.name }),
    el('div', { class: 'muted', style: 'font-size:12.5px;margin-bottom:6px', text: tool.desc }),
    el('div', { class: 'field' }, [
      el('label', { text: 'Target' }),
      el('input', { class: 'input mono', id: 'runTarget', value: state.activeTarget })
    ]),
    ...(tool.options || []).map(o => optionField(o, opts)),
    tool.requiresFlags ? el('div', { class: 'banner', style: 'margin:12px 0 0' }, [el('span', { class: 'ico', html: icon('alert') }), el('div', { text: 'This tool needs module/flags supplied below (see docs).' })]) : null,
    el('div', { class: 'field' }, [
      el('label', { text: 'Extra flags (optional)' }),
      el('textarea', { class: 'input', id: 'runExtra', placeholder: tool.requiresFlags ? 'e.g. -l admin -P passwords.txt http-post-form "..."' : 'e.g. -p 80,443' })
    ]),
    el('div', { style: 'display:flex;gap:9px;margin-top:16px' }, [
      el('button', { class: 'btn btn-primary', id: 'runGo', html: icon('play') + ' Run scan', onclick: () => startRun(tool) }),
      el('button', { class: 'btn btn-danger', id: 'runStop', text: 'Stop', disabled: true, onclick: stopRun })
    ]),
    el('div', { class: 'help', html: 'Back to <a href="#" id="runBack">' + tool.category + '</a>' })
  ]);

  const console_ = el('div', { class: 'console' }, [
    el('div', { class: 'console-head' }, [
      el('div', { class: 'cmd', id: 'runCmd', text: 'Ready. Configure and press Run.' }),
      el('div', { id: 'runLive' })
    ]),
    el('div', { class: 'console-body', id: 'runConsole' })
  ]);

  v.replaceChildren(el('div', { class: 'run-wrap' }, [form, console_]));
  runCtx.bodyEl = $('#runConsole');
  $('#runBack').addEventListener('click', (e) => { e.preventDefault(); navigate(tool.category); });
  // keep opts in sync
  form._opts = opts;
}

function optionField(o, opts) {
  if (o.type === 'bool') {
    const label = el('label', { class: 'check' }, [
      el('input', { type: 'checkbox', checked: o.default, onchange: (e) => opts[o.key] = e.target.checked }),
      el('span', { text: o.label })
    ]);
    return el('div', { class: 'field' }, label);
  }
  if (o.type === 'select') {
    const sel = el('select', { class: 'input', onchange: (e) => opts[o.key] = e.target.value },
      o.values.map(val => el('option', { value: val, selected: val === o.default, text: val === '' ? '(default)' : val })));
    return el('div', { class: 'field' }, [el('label', { text: o.label }), sel]);
  }
  return el('div', { class: 'field' }, [
    el('label', { text: o.label }),
    el('input', { class: 'input mono', value: o.default || '', oninput: (e) => opts[o.key] = e.target.value })
  ]);
}

async function startRun(tool) {
  if (runCtx.running) return;
  const target = $('#runTarget').value.trim();
  if (!target) return toast('Target required', 'bad');
  const chk = await Z.auth.check(target);
  if (!chk.authorized) { confirmAuthorization(target, () => startRun(tool)); return; }

  const opts = $('.run-form')._opts || {};
  opts.extraFlags = $('#runExtra').value;

  runCtx.bodyEl.textContent = '';
  $('#runGo').disabled = true; $('#runStop').disabled = false;
  runCtx.running = true;

  const res = await Z.scan.run({ toolId: tool.id, target, options: opts });
  if (!res.ok) {
    runCtx.running = false; $('#runGo').disabled = false; $('#runStop').disabled = true;
    if (res.error === 'NOT_AUTHORIZED') return confirmAuthorization(target, () => startRun(tool));
    if (res.error === 'TOOL_NOT_INSTALLED') return toast(tool.name + ' is not installed.', 'bad');
    appendConsole('\n[zudo] ' + res.error + '\n', 'err');
    toast(res.error, 'bad');
  }
}

function stopRun() { if (runCtx.runId) Z.scan.kill(runCtx.runId); }

function onScanStarted({ runId, commandLine }) {
  runCtx.runId = runId;
  $('#runCmd') && ($('#runCmd').textContent = '$ ' + commandLine);
  $('#runLive') && ($('#runLive').innerHTML = '<span class="live-dot"></span>');
  appendConsole('[zudo] started: ' + commandLine + '\n', 'sys');
}
function onScanData({ runId, chunk, stream }) {
  if (runId !== runCtx.runId) return;
  appendConsole(chunk, stream === 'stderr' ? 'err' : '');
}
function onScanDone({ runId, code }) {
  if (runId !== runCtx.runId) return;
  appendConsole(`\n[zudo] finished (exit ${code})\n`, 'sys');
  runCtx.running = false;
  $('#runLive') && ($('#runLive').innerHTML = '');
  $('#runGo') && ($('#runGo').disabled = false);
  $('#runStop') && ($('#runStop').disabled = true);
  toast('Scan finished (exit ' + code + ')', code === 0 ? 'good' : '');
}
function appendConsole(text, cls) {
  if (!runCtx.bodyEl) return;
  const span = el('span', { class: cls || '', text });
  runCtx.bodyEl.appendChild(span);
  runCtx.bodyEl.scrollTop = runCtx.bodyEl.scrollHeight;
}

// ================= AUTHORIZATION =================
function confirmAuthorization(target, onDone) {
  let checked = false;
  const btn = el('button', { class: 'btn btn-primary', text: 'Confirm & authorize', disabled: true, onclick: async () => {
    const r = await Z.auth.confirm(target);
    if (r.ok) {
      state.targets = r.targets; state.activeTarget = target;
      updateTargetPill(); closeModal(); toast('Target authorized: ' + target, 'good');
      if (onDone) onDone();
    }
  }});
  openModal(el('div', {}, [
    el('h3', { text: 'Confirm authorization' }),
    el('p', { class: 'muted', html: 'You are about to run security tests against:<br><strong class="mono">' + esc(target) + '</strong>' }),
    el('label', { class: 'check', style: 'margin-top:14px' }, [
      el('input', { type: 'checkbox', onchange: (e) => { checked = e.target.checked; btn.disabled = !checked; } }),
      el('span', { text: 'I own this target, or I have explicit written authorization to test it. I accept responsibility for this testing.' })
    ]),
    el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn btn-ghost', text: 'Cancel', onclick: closeModal }),
      btn
    ])
  ]));
}

function openTargetManager(thenOpenTool) {
  const input = el('input', { class: 'input mono', placeholder: 'example.com  or  https://app.example.com  or  192.168.1.10' });
  const list = el('div', { style: 'margin-top:12px;display:flex;flex-direction:column;gap:7px' },
    state.targets.length ? state.targets.map(t => el('div', { class: 'ci', style: 'padding:9px 12px;display:flex;justify-content:space-between;align-items:center' }, [
      el('span', { class: 'mono', text: t.target }),
      el('button', { class: 'btn btn-sm', text: state.activeTarget === t.target ? 'Active' : 'Use', disabled: state.activeTarget === t.target, onclick: () => { state.activeTarget = t.target; updateTargetPill(); closeModal(); toast('Active target: ' + t.target); } })
    ])) : [el('div', { class: 'muted', text: 'No authorized targets yet.' })]);

  openModal(el('div', {}, [
    el('h3', { text: 'Target & authorization' }),
    el('p', { class: 'muted', text: 'Add a target you own or are authorized to test. You will confirm ownership before anything runs against it.' }),
    el('div', { class: 'field' }, [el('label', { text: 'New target' }), input]),
    el('div', { class: 'modal-actions', style: 'justify-content:flex-start;margin-top:12px' }, [
      el('button', { class: 'btn btn-primary', text: 'Authorize target', onclick: () => {
        const val = input.value.trim(); if (!val) return;
        confirmAuthorization(val, () => { if (thenOpenTool) openRun(thenOpenTool); });
      }})
    ]),
    el('div', { style: 'border-top:1px solid var(--line-soft);margin-top:8px;padding-top:10px' }, [
      el('div', { class: 'muted', style: 'font-size:12px;margin-bottom:4px', text: 'Authorized targets' }),
      list
    ])
  ]));
}

// ================= POST-EXPLOITATION (guided) =================
function renderPostExploit(v) {
  const KEY = 'zudo.post.' + (state.activeTarget || 'default');
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  const items = [
    ['Document access path', 'Record exactly how access was gained (which finding, which parameter/port). Reproducibility is key for the report.'],
    ['Assess impact, don’t pivot blindly', 'On your own systems, confirm what data/functions the access exposes. Avoid touching unrelated systems or real user data.'],
    ['Check privilege level', 'Determine the privileges obtained (user vs admin/root) and whether escalation is possible via misconfig.'],
    ['Look for sensitive data exposure', 'Config files, credentials, API keys, PII. Note where they live and whether they’re encrypted at rest.'],
    ['Review persistence surfaces', 'Identify where an attacker could persist (cron, services, webshells) so you can harden them — do not install any.'],
    ['Clean up test artifacts', 'Remove any files/accounts you created during testing. Restore any changed configuration.'],
    ['Capture evidence for findings', 'Screenshots and command output for each issue. Add them as findings in Analyse → Report.']
  ];
  const nodes = items.map(([t, d], i) => {
    const id = 'pe' + i;
    return el('label', { class: 'ci' }, [
      el('input', { type: 'checkbox', checked: !!saved[id], onchange: (e) => { saved[id] = e.target.checked; localStorage.setItem(KEY, JSON.stringify(saved)); } }),
      el('div', {}, [el('div', { class: 't', text: t }), el('div', { class: 'd', text: d })])
    ]);
  });
  v.replaceChildren(
    el('div', { class: 'banner info' }, [el('span', { class: 'ico', html: icon('lock') }), el('div', { html: 'Post-exploitation in Zudo is a <strong>guided verification checklist</strong>, not automated attacks. Use it to measure and document the impact of a confirmed issue on your own systems, then harden them.' })]),
    sectionHeader('Verification checklist' + (state.activeTarget ? ' · ' + state.activeTarget : ''), 'Saved locally per target'),
    el('div', { class: 'checklist' }, nodes)
  );
}

// ================= ANALYSE =================
const analyse = { selectedId: null, filter: '', hasKey: false, scan: null };

async function renderAnalyse(v) {
  state.scans = await Z.scans.list();
  analyse.hasKey = (await Z.settings.hasApiKey()).hasApiKey;
  if (analyse.selectedId && !state.scans.find(s => s.id === analyse.selectedId)) analyse.selectedId = null;

  const search = el('input', { class: 'analyse-search', placeholder: 'Filter by tool or target…', value: analyse.filter,
    oninput: (e) => { analyse.filter = e.target.value; renderScanList(); } });

  const left = el('div', { class: 'card' }, [
    el('div', { class: 'section-h', style: 'margin-bottom:2px' }, [
      el('h2', { text: 'Scans' }),
      el('span', { class: 'count-pill', text: String(state.scans.length) })
    ]),
    el('div', { class: 'sub muted', style: 'font-size:12.5px', text: 'Pick a scan to review its output or get an AI breakdown.' }),
    search,
    el('div', { class: 'scan-list', id: 'scanList' })
  ]);

  const right = el('div', { class: 'card analyse-out', id: 'analyseOut' });

  v.replaceChildren(el('div', { class: 'analyse-grid' }, [left, right]));
  renderScanList();
  renderAnalyseRight();

  if (!analyse.hasKey) {
    // non-blocking hint shown in the right pane placeholder (handled in renderAnalyseRight)
  }
}

function renderScanList() {
  const box = $('#scanList'); if (!box) return;
  const f = analyse.filter.trim().toLowerCase();
  const list = state.scans.filter(s => !f || (s.toolName + ' ' + s.target).toLowerCase().includes(f));
  if (!list.length) {
    box.replaceChildren(el('div', { class: 'empty', style: 'padding:30px 12px', html: icon('chart', 'ico') + '<div>' + (state.scans.length ? 'No scans match your filter.' : 'No scans yet. Run one from Scan or Recon.') + '</div>' }));
    return;
  }
  box.replaceChildren(...list.map(s => el('div', { class: 'scan-item' + (s.id === analyse.selectedId ? ' active' : ''), onclick: () => selectScan(s.id) }, [
    el('div', { class: 'si-top' }, [
      el('span', { class: 'si-tool', text: s.toolName }),
      el('span', { class: 'badge risk-' + (s.risk || 'active'), text: s.risk || 'active' }),
      el('span', { class: 'chip-exit ' + (s.code === 0 ? 'ok' : 'bad'), text: s.code === 0 ? '✓ 0' : 'exit ' + s.code })
    ]),
    el('div', { class: 'si-target', title: s.target, text: s.target }),
    el('div', { class: 'si-meta' }, [el('span', { text: fmtAgo(s.startedAt) })])
  ])));
}

async function selectScan(id) {
  analyse.selectedId = id;
  analyse.scan = await Z.scans.get(id);
  renderScanList();
  renderAnalyseRight();
}

function renderAnalyseRight() {
  const out = $('#analyseOut'); if (!out) return;
  if (!analyse.selectedId || !analyse.scan) {
    out.replaceChildren(el('div', { class: 'empty', html: icon('sparkle', 'ico')
      + '<div>Select a scan on the left to review its output, then press <strong>Analyse with AI</strong> for an explained, severity-rated breakdown with remediation.</div>'
      + (analyse.hasKey ? '' : '<div class="muted" style="margin-top:8px;font-size:12px">Add your Anthropic API key in Settings to enable AI analysis.</div>') }));
    return;
  }
  const s = analyse.scan;
  out.replaceChildren(
    el('div', { class: 'section-h', style: 'align-items:flex-start' }, [
      el('div', {}, [
        el('h2', { style: 'margin:0', text: s.toolName }),
        el('div', { class: 'muted', style: 'font-size:12.3px;margin-top:2px', text: s.target + ' · ' + fmtTime(s.startedAt) + ' · exit ' + s.code })
      ]),
      el('span', { class: 'chip-exit ' + (s.code === 0 ? 'ok' : 'bad'), style: 'margin-left:0', text: s.code === 0 ? '✓ success' : 'exit ' + s.code })
    ]),
    el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:4px' }, [
      el('button', { class: 'btn btn-primary btn-sm', html: icon('sparkle') + ' Analyse with AI', onclick: () => analyseScan(s.id) }),
      el('button', { class: 'btn btn-sm', text: 'Add as finding', onclick: () => addFindingFrom(s.id, '') }),
      el('button', { class: 'btn btn-sm btn-ghost', html: icon('external', 'ico') + ' Full output', onclick: () => viewScan(s.id) })
    ]),
    el('div', { class: 'cmd mono', style: 'font-size:11.5px;color:#8fb3ff;margin-top:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', text: '$ ' + (s.commandLine || '') }),
    el('div', { class: 'out-preview', text: (s.output || '').trim() || '(no output captured)' }),
    el('div', { id: 'aiPanel' })
  );
}

async function analyseScan(id) {
  if (!analyse.hasKey) { toast('Add your Anthropic API key in Settings first.', 'bad'); navigate('settings'); return; }
  const panel = $('#aiPanel'); if (!panel) return;
  panel.replaceChildren(el('div', { class: 'empty', style: 'padding:26px', html: '<span class="spin"></span><div style="margin-top:8px">Analysing with Claude…</div>' }));
  const r = await Z.ai.analyzeScan({ scanId: id, model: state.settings.anthropicModel });
  if (!r.ok) { panel.replaceChildren(el('div', { class: 'banner', style: 'margin-top:14px' }, [el('span', { class: 'ico', html: icon('alert') }), el('div', { text: r.error })])); return; }
  panel.replaceChildren(
    el('div', { class: 'section-h', style: 'margin:16px 2px 8px' }, [
      el('h2', { html: icon('sparkle') + ' AI analysis' }),
      el('button', { class: 'btn btn-sm btn-primary', text: 'Add as finding', onclick: () => addFindingFrom(id, r.text) })
    ]),
    el('div', { class: 'msg ai', style: 'max-width:100%', html: md(r.text) })
  );
}

async function addFindingFrom(scanId, text) {
  const scan = await Z.scans.get(scanId);
  state.findings = await Z.findings.get();
  state.findings.push({
    id: 'f' + Date.now(), title: scan.toolName + ' findings — ' + scan.target,
    severity: 'medium', target: scan.target, tool: scan.toolName,
    description: text.slice(0, 4000), evidence: (scan.output || '').slice(0, 1500), remediation: ''
  });
  await Z.findings.set(state.findings);
  toast('Added to report findings', 'good');
}

async function viewScan(id) {
  const s = await Z.scans.get(id);
  openModal(el('div', { style: 'width:min(760px,94vw)' }, [
    el('h3', { text: s.toolName + ' · ' + s.target }),
    el('div', { class: 'muted', style: 'font-size:12px', text: fmtTime(s.startedAt) + ' · exit ' + s.code }),
    el('div', { class: 'console', style: 'margin-top:12px;height:50vh' }, [
      el('div', { class: 'console-head' }, el('div', { class: 'cmd', text: '$ ' + s.commandLine })),
      el('div', { class: 'console-body', text: s.output || '(no output)' })
    ]),
    el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn btn-danger', html: icon('trash') + ' Delete', onclick: async () => { await Z.scans.del(id); closeModal(); toast('Scan deleted'); if (state.view === 'analyse' || state.view === 'dashboard') render(); } }),
      el('button', { class: 'btn btn-primary', text: 'Close', onclick: closeModal })
    ])
  ]));
}

// ================= REPORT =================
async function renderReport(v) {
  state.findings = await Z.findings.get();
  const meta = JSON.parse(localStorage.getItem('zudo.reportMeta') || '{}');
  if (!meta.target && state.activeTarget) meta.target = state.activeTarget;
  if (!meta.date) meta.date = new Date().toISOString().slice(0, 10);
  const save = () => localStorage.setItem('zudo.reportMeta', JSON.stringify(meta));

  const metaForm = el('div', { class: 'card' }, [
    sectionHeader('Report details', ''),
    el('div', { class: 'form-grid' }, [
      field('Title', meta.title || 'Penetration Test Report', (x) => { meta.title = x; save(); }),
      field('Target', meta.target || '', (x) => { meta.target = x; save(); }),
      field('Assessor', meta.assessor || '', (x) => { meta.assessor = x; save(); }),
      field('Date', meta.date, (x) => { meta.date = x; save(); })
    ]),
    el('div', { class: 'field' }, [
      el('label', { text: 'Executive summary (optional)' }),
      el('textarea', { class: 'input', style: 'font-family:inherit', placeholder: 'Leave blank to auto-generate from findings.', oninput: (e) => { meta.summary = e.target.value; save(); }, text: meta.summary || '' })
    ])
  ]);

  const findingsCard = el('div', { class: 'card' }, [
    el('div', { class: 'section-h' }, [el('h2', { text: 'Findings (' + state.findings.length + ')' }), el('button', { class: 'btn btn-sm', text: '+ Add finding', onclick: () => editFinding(null) })]),
    state.findings.length ? el('div', { class: 'grid', style: 'gap:10px' }, state.findings.map(f => el('div', { class: 'card', style: 'padding:13px 15px;border-left:3px solid var(--accent)' }, [
      el('div', { style: 'display:flex;justify-content:space-between;gap:8px;align-items:center' }, [
        el('div', { style: 'font-weight:700', text: f.title }),
        el('span', { class: 'badge', style: sevStyle(f.severity), text: (f.severity || 'info').toUpperCase() })
      ]),
      el('div', { class: 'muted', style: 'font-size:12.5px;margin:4px 0', text: (f.target || '') + (f.tool ? ' · ' + f.tool : '') }),
      el('div', { class: 'row-actions' }, [
        el('button', { class: 'btn btn-sm', text: 'Edit', onclick: () => editFinding(f) }),
        el('button', { class: 'btn btn-sm btn-danger', text: 'Remove', onclick: async () => { state.findings = state.findings.filter(x => x.id !== f.id); await Z.findings.set(state.findings); render(); } })
      ])
    ]))) : el('div', { class: 'empty', html: icon('doc', 'ico') + '<div>No findings yet. Add them here or from Analyse.</div>' })
  ]);

  const exportBar = el('div', { class: 'card', style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' }, [
    el('div', { style: 'font-weight:600' }, 'Export report:'),
    el('button', { class: 'btn', text: 'Markdown', onclick: () => exportReport(meta, 'md') }),
    el('button', { class: 'btn', text: 'HTML', onclick: () => exportReport(meta, 'html') }),
    el('button', { class: 'btn btn-primary', html: icon('doc') + ' PDF', onclick: () => exportReport(meta, 'pdf') }),
    el('button', { class: 'btn btn-ghost', text: 'Preview', onclick: () => previewReport(meta) })
  ]);

  v.replaceChildren(metaForm, el('div', { style: 'height:16px' }), findingsCard, el('div', { style: 'height:16px' }), exportBar);
}

function sevStyle(sev) {
  const c = { critical: '#ff4d6d', high: '#ff7a45', medium: '#ffc53d', low: '#4d7cff', info: '#8aa0c2' }[(sev || 'info').toLowerCase()] || '#8aa0c2';
  return `background:${c}1a;color:${c};border-color:${c}66`;
}
function field(label, value, oninput) {
  return el('div', { class: 'field' }, [el('label', { text: label }), el('input', { class: 'input', value: value || '', oninput: (e) => oninput(e.target.value) })]);
}

function editFinding(f) {
  const isNew = !f;
  f = f || { id: 'f' + Date.now(), severity: 'medium', target: state.activeTarget || '' };
  const d = { ...f };
  const sevSel = el('select', { class: 'input', onchange: (e) => d.severity = e.target.value },
    ['critical', 'high', 'medium', 'low', 'info'].map(s => el('option', { value: s, selected: s === (d.severity || 'medium'), text: s })));
  openModal(el('div', { style: 'width:min(640px,94vw)' }, [
    el('h3', { text: isNew ? 'Add finding' : 'Edit finding' }),
    el('div', { class: 'form-grid' }, [
      el('div', { class: 'field' }, [el('label', { text: 'Title' }), el('input', { class: 'input', value: d.title || '', oninput: (e) => d.title = e.target.value })]),
      el('div', { class: 'field' }, [el('label', { text: 'Severity' }), sevSel])
    ]),
    el('div', { class: 'form-grid' }, [
      el('div', { class: 'field' }, [el('label', { text: 'Affected target' }), el('input', { class: 'input', value: d.target || '', oninput: (e) => d.target = e.target.value })]),
      el('div', { class: 'field' }, [el('label', { text: 'Discovered with' }), el('input', { class: 'input', value: d.tool || '', oninput: (e) => d.tool = e.target.value })])
    ]),
    el('div', { class: 'field' }, [el('label', { text: 'Description' }), el('textarea', { class: 'input', style: 'font-family:inherit', text: d.description || '', oninput: (e) => d.description = e.target.value })]),
    el('div', { class: 'field' }, [el('label', { text: 'Evidence' }), el('textarea', { class: 'input', text: d.evidence || '', oninput: (e) => d.evidence = e.target.value })]),
    el('div', { class: 'field' }, [el('label', { text: 'Remediation' }), el('textarea', { class: 'input', style: 'font-family:inherit', text: d.remediation || '', oninput: (e) => d.remediation = e.target.value })]),
    el('div', { class: 'modal-actions' }, [
      el('button', { class: 'btn btn-ghost', text: 'Cancel', onclick: closeModal }),
      el('button', { class: 'btn btn-primary', text: 'Save finding', onclick: async () => {
        state.findings = await Z.findings.get();
        const idx = state.findings.findIndex(x => x.id === d.id);
        if (idx >= 0) state.findings[idx] = d; else state.findings.push(d);
        await Z.findings.set(state.findings);
        closeModal(); render();
      }})
    ])
  ]));
}

async function exportReport(meta, format) {
  const r = await Z.report.export({ meta, format });
  if (r.ok) { toast('Saved: ' + r.filePath, 'good'); Z.showInFolder(r.filePath); }
  else if (!r.canceled) toast('Export failed: ' + (r.error || ''), 'bad');
}
async function previewReport(meta) {
  const r = await Z.report.build({ meta, format: 'html' });
  const w = window.open('', '_blank');
  if (w) { w.document.write(r.content); w.document.close(); }
  else toast('Popup blocked — use Export instead.', 'bad');
}

// ================= AI ASSISTANT =================
const chat = { messages: [], streaming: false };
async function renderAI(v) {
  const hasKey = (await Z.settings.hasApiKey()).hasApiKey;
  const body = el('div', { class: 'chat-body', id: 'chatBody' });
  const ta = el('textarea', { placeholder: hasKey ? 'Ask about a finding, a CVE, how to fix something…' : 'Add your Anthropic API key in Settings to enable the assistant.', rows: 1, disabled: !hasKey });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(ta); } });
  const sendBtn = el('button', { class: 'btn btn-primary', html: icon('sparkle'), disabled: !hasKey, onclick: () => sendChat(ta) });

  const wrap = el('div', { class: 'chat' }, [
    body,
    el('div', { class: 'chat-input' }, [ta, sendBtn])
  ]);
  v.replaceChildren(wrap);
  renderChat();

  if (!hasKey) {
    body.replaceChildren(el('div', { class: 'chat-empty' }, [
      el('img', { src: '../assets/dragon-icon.png' }),
      el('div', { html: '<strong>Zudo AI Assistant</strong><br>Powered by Claude. Add your Anthropic API key in Settings to turn it on.' }),
      el('button', { class: 'btn btn-primary', style: 'margin-top:12px', text: 'Open Settings', onclick: () => navigate('settings') })
    ]));
  }
}

function renderChat() {
  const body = $('#chatBody'); if (!body) return;
  if (!chat.messages.length) {
    body.replaceChildren(el('div', { class: 'chat-empty' }, [
      el('img', { src: '../assets/dragon-icon.png' }),
      el('div', { html: '<strong>How can I help secure your systems?</strong><br>I can explain findings, rate severity, and suggest fixes.' }),
      el('div', { class: 'suggest' }, [
        chip('Explain what an open port 22 means'),
        chip('How do I fix a missing HSTS header?'),
        chip('What should I test on my login page?')
      ])
    ]));
    return;
  }
  body.replaceChildren(...chat.messages.map(m => el('div', { class: 'msg ' + (m.role === 'user' ? 'user' : 'ai'), html: m.role === 'user' ? esc(m.content) : md(m.content) })));
  body.scrollTop = body.scrollHeight;
}
function chip(text) { return el('button', { class: 'chip', text, onclick: () => { const ta = $('.chat-input textarea'); ta.value = text; sendChat(ta); } }); }

async function sendChat(ta) {
  const text = ta.value.trim();
  if (!text || chat.streaming) return;
  ta.value = '';
  chat.messages.push({ role: 'user', content: text });
  chat.messages.push({ role: 'assistant', content: '' });
  renderChat();
  const aiIdx = chat.messages.length - 1;
  chat.streaming = true;

  let context = '';
  if (state.activeTarget) context = 'Active target under test: ' + state.activeTarget;

  const off = Z.ai.onDelta(({ delta }) => {
    chat.messages[aiIdx].content += delta;
    const body = $('#chatBody');
    if (body && body.lastChild) body.lastChild.innerHTML = md(chat.messages[aiIdx].content);
    if (body) body.scrollTop = body.scrollHeight;
  });

  const msgs = chat.messages.slice(0, -1).map(m => ({ role: m.role, content: m.content }));
  const r = await Z.ai.chat({ messages: msgs, context, model: state.settings.anthropicModel });
  off && off();
  chat.streaming = false;
  if (!r.ok) {
    chat.messages[aiIdx].content = '⚠️ ' + (r.error || 'Request failed') + (r.error === 'NO_API_KEY' ? ' — add your key in Settings.' : '');
    renderChat();
  }
}

// ================= AUTO-UPDATE UI =================
async function doUpdateAction() {
  const u = state.update || {};
  if (u.status === 'ready') { Z.update.install(); return; }
  const r = await Z.update.download();
  if (r && r.opened) toast('Opening the download page…');
  else if (r && !r.ok) toast(r.error || 'Update failed', 'bad');
}

function onUpdateStatus(s) {
  if (!s) return;
  state.update = { ...(state.update || {}), ...s };
  if (state.view === 'settings') { const box = document.getElementById('updateBox'); if (box) renderUpdateBox(box); }

  // global notification banner when an update is available / downloading / ready
  let bar = document.getElementById('updateBar');
  const u = state.update;
  const show = ['available', 'downloading', 'ready'].includes(u.status);
  if (!show) { if (bar) bar.remove(); return; }
  const ver = (u.info && u.info.version) ? 'v' + u.info.version + ' ' : '';
  let text, btn = null;
  if (u.status === 'available') { text = 'Zudo ' + ver + 'is available'; btn = { label: u.manual ? 'Download update' : 'Update now', fn: doUpdateAction }; }
  else if (u.status === 'downloading') { text = 'Downloading update… ' + (u.progress || 0) + '%'; }
  else { text = 'Update ' + ver + 'ready'; btn = { label: 'Restart & install', fn: () => Z.update.install() }; }

  const kids = [el('span', { html: icon('sparkle') + ' ' + text })];
  if (btn) kids.push(el('button', { class: 'btn btn-sm', style: 'background:#ffffff22;border-color:#ffffff55;color:#fff', text: btn.label, onclick: btn.fn }));
  kids.push(el('button', { class: 'btn btn-sm', style: 'background:transparent;border-color:#ffffff33;color:#fff', text: '✕', title: 'Dismiss', onclick: () => bar && bar.remove() }));
  if (!bar) {
    bar = el('div', { id: 'updateBar', style: 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:70;display:flex;gap:12px;align-items:center;background:linear-gradient(180deg,var(--accent),var(--accent-2));color:#fff;padding:11px 16px;border-radius:12px;box-shadow:var(--shadow)' });
    document.body.appendChild(bar);
  }
  bar.replaceChildren(...kids);
}

function renderUpdateBox(box) {
  const u = state.update || {};
  const label = {
    checking: 'Checking for updates…', current: 'You’re on the latest version.',
    available: 'Update ' + ((u.info && u.info.version) ? 'v' + u.info.version + ' ' : '') + 'available.',
    downloading: 'Downloading update… ' + (u.progress || 0) + '%',
    ready: 'Update v' + ((u.info && u.info.version) || '') + ' downloaded — ready to install.',
    error: 'Update check failed: ' + (u.error || ''), idle: ''
  }[u.status] || '';
  const actionBtn = (u.status === 'available')
    ? el('button', { class: 'btn btn-primary', text: u.manual ? 'Download update' : 'Update now', onclick: doUpdateAction })
    : (u.status === 'ready')
      ? el('button', { class: 'btn btn-primary', text: 'Restart & install', onclick: () => Z.update.install() })
      : null;
  box.replaceChildren(...[
    el('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, [
      el('div', { style: 'font-weight:600' }, 'Version ' + (u.version || state.info.version)),
      u.supported === false ? el('span', { class: 'muted', style: 'font-size:12.5px', text: '(auto-update active only in the installed app)' }) : null
    ]),
    label ? el('div', { class: 'muted', style: 'margin-top:4px;font-size:12.8px', text: label }) : null,
    u.manual ? el('div', { class: 'muted', style: 'margin-top:2px;font-size:12px', text: 'On this unsigned macOS build, “Update” opens the download page. Sign the app to enable one-click install.' }) : null,
    el('div', { style: 'display:flex;gap:9px;margin-top:12px' }, [
      el('button', { class: 'btn', html: icon('refresh') + ' Check for updates', onclick: async () => { const r = await Z.update.check(); if (!r.ok) toast(r.error, 'bad'); } }),
      actionBtn
    ].filter(Boolean))
  ].filter(Boolean));
}

// ================= SETTINGS =================
async function renderSettings(v) {
  state.settings = await Z.settings.get();
  const models = [
    ['claude-opus-5-5', 'Claude Opus 5.5 — most capable (recommended)'],
    ['claude-sonnet-5-5', 'Claude Sonnet 5.5 — fast & balanced'],
    ['claude-haiku-5-5', 'Claude Haiku 5.5 — fastest & cheapest']
  ];
  const keyInput = el('input', { class: 'input mono', type: 'password', placeholder: state.settings.hasApiKey ? '•••••••••• (saved)' : 'sk-ant-...' });
  const modelSel = el('select', { class: 'input', onchange: async (e) => { await Z.settings.set({ anthropicModel: e.target.value }); state.settings.anthropicModel = e.target.value; toast('Model set'); } },
    models.map(([id, label]) => el('option', { value: id, selected: id === state.settings.anthropicModel, text: label })));

  v.replaceChildren(
    el('div', { class: 'card', style: 'max-width:720px' }, [
      sectionHeader('AI assistant (Claude)', 'Your key is stored encrypted on this device and used only to call the Anthropic API.'),
      el('div', { class: 'field' }, [
        el('label', { text: 'Anthropic API key' }),
        keyInput,
        el('div', { class: 'help', html: 'Get a key at <a href="#" id="getKey">console.anthropic.com</a>. Stored with OS-level encryption (safeStorage).' })
      ]),
      el('div', { class: 'field' }, [el('label', { text: 'Model' }), modelSel]),
      el('div', { style: 'display:flex;gap:9px;margin-top:14px' }, [
        el('button', { class: 'btn btn-primary', text: 'Save key', onclick: async () => {
          const val = keyInput.value.trim(); if (!val) return toast('Enter a key', 'bad');
          await Z.settings.setApiKey(val); keyInput.value = ''; state.settings.hasApiKey = true;
          toast('API key saved', 'good');
        }}),
        el('button', { class: 'btn', text: 'Test connection', onclick: async () => {
          toast('Testing…'); const r = await Z.ai.test({ model: state.settings.anthropicModel });
          toast(r.ok ? 'Connection OK ✓' : 'Failed: ' + r.error, r.ok ? 'good' : 'bad');
        }}),
        state.settings.hasApiKey ? el('button', { class: 'btn btn-danger', text: 'Remove key', onclick: async () => { await Z.settings.setApiKey(''); state.settings.hasApiKey = false; toast('Key removed'); renderSettings(v); } }) : null
      ])
    ]),
    el('div', { style: 'height:16px' }),
    el('div', { class: 'card', style: 'max-width:720px' }, [
      sectionHeader('Tools', 'Zudo orchestrates external CLI tools. Install the ones you need, then re-check.'),
      el('div', { style: 'display:flex;gap:9px;align-items:center;flex-wrap:wrap' }, [
        el('button', { class: 'btn btn-primary', html: icon('box') + ' Run setup wizard', onclick: () => openWizard(true) }),
        el('button', { class: 'btn', html: icon('refresh') + ' Re-check installed tools', onclick: async () => {
          const upd = await Z.recheckTools();
          const map = Object.fromEntries(upd.map(u => [u.id, u.installed]));
          state.catalog.tools.forEach(t => { if (map[t.id] != null) t.installed = map[t.id]; });
          updateToolStatus(); buildNav(); navigate('settings');
          toast('Tools re-checked', 'good');
        }}),
        el('div', { class: 'muted', text: state.catalog.tools.filter(t => t.installed).length + ' of ' + state.catalog.tools.length + ' detected' })
      ])
    ]),
    el('div', { style: 'height:16px' }),
    el('div', { class: 'card', style: 'max-width:720px' }, [
      sectionHeader('Updates', 'Zudo updates itself automatically from GitHub Releases.'),
      el('div', { id: 'updateBox' })
    ]),
    el('div', { style: 'height:16px' }),
    el('div', { class: 'card', style: 'max-width:720px' }, [
      sectionHeader('About', ''),
      el('div', { class: 'muted', html: `Zudo v${state.info.version} — Penetration Testing Framework.<br>An orchestration dashboard for authorized security testing of your own assets. Discover · Exploit · Secure.` })
    ])
  );
  $('#getKey') && $('#getKey').addEventListener('click', (e) => { e.preventDefault(); Z.openExternal('https://console.anthropic.com/settings/keys'); });
  try { state.update = await Z.update.state(); } catch (_) {}
  const ub = $('#updateBox'); if (ub) renderUpdateBox(ub);
}

// ================= SETUP WIZARD =================
const wiz = { state: null, step: 0, selected: new Set(), results: [], offs: [] };

function catName(id) {
  const c = (state.catalog && state.catalog.categories || []).find(x => x.id === id);
  return c ? c.name : id;
}

async function openWizard(force) {
  wiz.state = await Z.setup.state();
  wiz.step = 0;
  wiz.selected = new Set();
  wiz.results = [];
  // default: check every tool that isn't installed and can be auto-installed
  wiz.state.plan.forEach(p => { if (!p.installed && p.autoInstallable) wiz.selected.add(p.id); });
  renderWizard();
}

function closeWizard() {
  wiz.offs.forEach(off => off && off()); wiz.offs = [];
  $('#wizardHost').replaceChildren();
}

function wizShell(bodyNodes, footNodes) {
  const dots = [0, 1, 2, 3].map(i => el('span', { class: 'dot' + (i === wiz.step ? ' on' : '') }));
  const host = $('#wizardHost');
  host.replaceChildren(el('div', { class: 'wiz-backdrop' }, [
    el('div', { class: 'wiz' }, [
      el('div', { class: 'wiz-head' }, [
        el('img', { src: '../assets/dragon-128.png', alt: '' }),
        el('div', {}, [el('div', { class: 't', text: 'Zudo Setup' }), el('div', { class: 's', text: 'Install your pentest toolkit' })]),
        el('div', { class: 'wiz-steps' }, dots)
      ]),
      el('div', { class: 'wiz-body', id: 'wizBody' }, bodyNodes),
      el('div', { class: 'wiz-foot' }, footNodes)
    ])
  ]));
}

function renderWizard() {
  if (wiz.step === 0) return wizWelcome();
  if (wiz.step === 1) return wizSelect();
  if (wiz.step === 2) return wizInstall();
  if (wiz.step === 3) return wizDone();
}

function wizWelcome() {
  const feats = [
    ['box', 'One-click toolkit', 'Zudo installs industry-standard tools (nmap, nuclei, sqlmap, ffuf and more) for you.'],
    ['shield', 'You stay in control', 'Pick exactly what to install. Everything comes from each tool’s official source.'],
    ['wand', 'Operational, not just installed', 'Tools that need extra setup (templates, wordlists, keys) are flagged and configured.'],
    ['sparkle', 'AI assistance', 'Claude explains findings and writes your reports — add your key in Settings.']
  ];
  const mgr = wiz.state.managers;
  const mgrList = Object.entries(mgr).filter(([, v]) => v).map(([k]) => k);
  wizShell([
    el('h2', { text: 'Welcome to Zudo' }),
    el('p', { class: 'lead', text: 'Zudo orchestrates a full penetration-testing toolkit against the websites and software you own. This wizard installs the tools you need so you can start testing right away.' }),
    el('div', { class: 'wiz-feat' }, feats.map(([ic, t, d]) => el('div', { class: 'f' }, [
      el('span', { class: 'ico', html: icon(ic) }),
      el('div', {}, [el('div', { class: 'ft', text: t }), el('div', { class: 'fd', text: d })])
    ]))),
    el('div', { class: 'banner info', style: 'margin-top:16px' }, [
      el('span', { class: 'ico', html: icon('box') }),
      el('div', { html: mgrList.length
        ? 'Package managers detected: <strong>' + mgrList.join(', ') + '</strong>. Zudo will use these to install your tools.'
        : 'No package manager was detected. On macOS install <strong>Homebrew</strong> (brew.sh), on Windows <strong>Chocolatey</strong>, then re-open this wizard. You can still install tools manually from each tool’s page.' })
    ])
  ], [
    el('button', { class: 'btn btn-ghost', text: 'Skip for now', onclick: async () => { await Z.setup.complete(); closeWizard(); } }),
    el('div', { class: 'sp' }),
    el('button', { class: 'btn btn-primary', html: icon('box') + ' Choose tools', onclick: () => { wiz.step = 1; renderWizard(); } })
  ]);
}

function wizSelect() {
  const cats = [...new Set(wiz.state.plan.map(p => p.category))];
  const body = [
    el('h2', { text: 'Choose your tools' }),
    el('p', { class: 'lead', text: 'All installable tools are selected by default. Uncheck anything you want to skip — you can install it later from its page. Tools marked “needs setup” get their extra steps handled for you.' }),
    el('div', { class: 'bundle-bar' }, [
      el('button', { class: 'btn btn-sm', text: 'Select all', onclick: () => { wiz.state.plan.forEach(p => { if (!p.installed && p.autoInstallable) wiz.selected.add(p.id); }); renderWizard(); } }),
      el('button', { class: 'btn btn-sm', text: 'Select none', onclick: () => { wiz.selected.clear(); renderWizard(); } }),
      el('span', { class: 'cnt', text: wiz.selected.size + ' selected' })
    ])
  ];
  cats.forEach(cid => {
    const tools = wiz.state.plan.filter(p => p.category === cid);
    body.push(el('div', { class: 'bundle-cat' }, [
      el('h3', { text: catName(cid) }),
      ...tools.map(p => wizToolRow(p))
    ]));
  });
  wizShell(body, [
    el('button', { class: 'btn btn-ghost', text: 'Back', onclick: () => { wiz.step = 0; renderWizard(); } }),
    el('div', { class: 'sp' }),
    el('button', { class: 'btn btn-primary', html: icon('download') + ' Install ' + wiz.selected.size + ' tool' + (wiz.selected.size === 1 ? '' : 's'),
      disabled: wiz.selected.size === 0,
      onclick: () => { wiz.step = 2; renderWizard(); } })
  ]);
}

function wizToolRow(p) {
  const pills = [];
  if (p.installed) pills.push(el('span', { class: 'pill ok', text: 'Installed' }));
  else if (!p.autoInstallable) pills.push(el('span', { class: 'pill manual', text: 'Manual' }));
  else pills.push(el('span', { class: 'pill mgr', text: p.manager }));
  if (p.extra) pills.push(el('span', { class: 'pill extra', text: 'needs setup' }));

  const canCheck = !p.installed && p.autoInstallable;
  const cb = el('input', { type: 'checkbox', checked: wiz.selected.has(p.id), disabled: !canCheck,
    onchange: (e) => { if (e.target.checked) wiz.selected.add(p.id); else wiz.selected.delete(p.id); $('.bundle-bar .cnt').textContent = wiz.selected.size + ' selected';
      const btn = document.querySelector('.wiz-foot .btn-primary'); if (btn) { btn.innerHTML = icon('download') + ' Install ' + wiz.selected.size + ' tool' + (wiz.selected.size === 1 ? '' : 's'); btn.disabled = wiz.selected.size === 0; } } });

  const note = p.installed ? null
    : (!p.autoInstallable && p.manualNote) ? el('div', { class: 'bd', text: p.manualNote })
    : p.extra ? el('div', { class: 'bd', text: p.extra.title }) : null;

  return el('label', { class: 'bundle-row' + (p.installed ? ' installed' : '') }, [
    cb,
    el('div', { style: 'flex:1' }, [
      el('div', { class: 'bn' }, [document.createTextNode(p.name), ...pills]),
      el('div', { class: 'bd', text: p.desc }),
      note
    ])
  ]);
}

async function wizInstall() {
  const ids = [...wiz.selected];
  const rows = {};
  const body = [
    el('h2', { text: 'Installing your toolkit' }),
    el('p', { class: 'lead', text: 'Zudo is installing the tools you chose. Keep this window open — it takes a few minutes.' }),
    el('div', { class: 'prog' }, el('span', { id: 'wizProg' })),
    el('div', { id: 'wizRows' }, ids.map(id => {
      const p = wiz.state.plan.find(x => x.id === id);
      const r = el('div', { class: 'inst-row', id: 'ir-' + id }, [
        el('span', { class: 'st', html: '<span class="spin"></span>' }),
        el('span', { class: 'nm', text: p ? p.name : id }),
        el('span', { class: 'msg', text: 'waiting…' })
      ]);
      rows[id] = r; return r;
    })),
    el('div', { class: 'wiz-log', id: 'wizLog' })
  ];
  wizShell(body, [
    el('span', { class: 'muted', style: 'font-size:12.5px', text: 'Installing… please wait' }),
    el('div', { class: 'sp' }),
    el('button', { class: 'btn btn-primary', id: 'wizInstDone', text: 'Finish', disabled: true, onclick: () => { wiz.step = 3; renderWizard(); } })
  ]);

  const log = $('#wizLog');
  const appendLog = (t) => { if (!log) return; log.appendChild(document.createTextNode(t)); log.scrollTop = log.scrollHeight; };

  wiz.offs.forEach(o => o && o()); wiz.offs = [];
  wiz.offs.push(Z.setup.onLog(({ text }) => appendLog(text)));
  wiz.offs.push(Z.setup.onProgress(({ id, index, total, status, note }) => {
    const r = document.getElementById('ir-' + id); if (!r) return;
    const st = r.querySelector('.st'), msg = r.querySelector('.msg');
    const pct = Math.round(((index + (status === 'installing' ? 0 : 1)) / total) * 100);
    const pb = $('#wizProg'); if (pb) pb.style.width = pct + '%';
    if (status === 'installing') { st.innerHTML = '<span class="spin"></span>'; msg.textContent = 'installing…'; }
    else if (status === 'done') { st.innerHTML = '<span class="dot-ok">' + icon('check') + '</span>'; msg.textContent = 'installed'; r.classList.add('done'); }
    else if (status === 'skipped') { st.innerHTML = '<span class="dot-ok">' + icon('check') + '</span>'; msg.textContent = 'already installed'; r.classList.add('done'); }
    else if (status === 'manual') { st.innerHTML = '<span class="dot-warn">' + icon('alert') + '</span>'; msg.textContent = 'needs manual step'; r.classList.add('manual'); }
    else { st.innerHTML = '<span class="dot-bad">' + icon('close') + '</span>'; msg.textContent = note || 'failed'; r.classList.add('failed'); }
  }));
  wiz.offs.push(Z.setup.onFinished(({ results }) => {
    wiz.results = results;
    const pb = $('#wizProg'); if (pb) pb.style.width = '100%';
    const btn = $('#wizInstDone'); if (btn) btn.disabled = false;
    const foot = document.querySelector('.wiz-foot .muted'); if (foot) foot.textContent = 'Done.';
    // refresh the main app's tool status in the background
    refreshCatalogAfterInstall();
  }));

  const res = await Z.setup.install(ids);
  if (!res || !res.ok) { appendLog('\n[zudo] installation could not start.\n'); const btn = $('#wizInstDone'); if (btn) btn.disabled = false; }
}

async function refreshCatalogAfterInstall() {
  try {
    const upd = await Z.recheckTools();
    const map = Object.fromEntries(upd.map(u => [u.id, u.installed]));
    state.catalog.tools.forEach(t => { if (map[t.id] != null) t.installed = map[t.id]; });
    updateToolStatus(); buildNav();
  } catch (_) {}
}

function wizDone() {
  const done = wiz.results.filter(r => r.status === 'done' || r.status === 'skipped');
  const failed = wiz.results.filter(r => r.status === 'failed');
  const manual = wiz.results.filter(r => r.status === 'manual');
  const extras = wiz.results.filter(r => r.extra && (r.status === 'done' || r.status === 'skipped'));

  const body = [
    el('h2', { text: 'Setup complete' }),
    el('p', { class: 'lead', html: '<strong style="color:var(--good)">' + done.length + '</strong> tool' + (done.length === 1 ? '' : 's') + ' ready'
      + (manual.length ? ' · <strong style="color:var(--label)">' + manual.length + '</strong> need a manual step' : '')
      + (failed.length ? ' · <strong style="color:#ff8ea0">' + failed.length + '</strong> failed' : '') + '.' })
  ];

  if (extras.length) {
    body.push(el('div', { class: 'bundle-cat' }, [
      el('h3', { text: 'Extra setup to be fully operational' }),
      ...extras.map(r => {
        const p = wiz.state.plan.find(x => x.id === r.id) || { name: r.id };
        return el('div', { class: 'bundle-row' }, [
          el('div', { style: 'flex:1' }, [
            el('div', { class: 'bn' }, [document.createTextNode(p.name), el('span', { class: 'pill extra', text: r.extra.title })]),
            ...(r.extra.steps || []).map(s => el('div', { class: 'bd', text: '• ' + s })),
            r.extra.docs ? el('a', { class: 'risk-note', href: '#', onclick: (e) => { e.preventDefault(); Z.openExternal(r.extra.docs); }, text: 'Open documentation ↗' }) : null
          ])
        ]);
      })
    ]));
  }
  if (manual.length || failed.length) {
    body.push(el('div', { class: 'bundle-cat' }, [
      el('h3', { text: 'Install manually later' }),
      ...[...manual, ...failed].map(r => {
        const p = wiz.state.plan.find(x => x.id === r.id) || { name: r.id, docs: '' };
        return el('div', { class: 'bundle-row manual' }, [
          el('div', { style: 'flex:1' }, [
            el('div', { class: 'bn' }, [document.createTextNode(p.name), el('span', { class: 'pill manual', text: r.status })]),
            el('div', { class: 'bd', text: r.note || 'Could not be installed automatically.' }),
            p.docs ? el('a', { class: 'risk-note', href: '#', onclick: (e) => { e.preventDefault(); Z.openExternal(p.docs); }, text: 'Open documentation ↗' }) : null
          ])
        ]);
      })
    ]));
  }

  body.push(el('div', { class: 'banner info', style: 'margin-top:16px' }, [
    el('span', { class: 'ico', html: icon('sparkle') }),
    el('div', { html: 'Tip: add your Anthropic API key in <strong>Settings</strong> to turn on the AI assistant, then set a target you own and run your first scan.' })
  ]));

  wizShell(body, [
    el('button', { class: 'btn btn-ghost', html: icon('refresh') + ' Re-run wizard', onclick: () => openWizard(true) }),
    el('div', { class: 'sp' }),
    el('button', { class: 'btn btn-primary', html: icon('check') + ' Enter Zudo', onclick: async () => { await Z.setup.complete(); closeWizard(); navigate('dashboard'); } })
  ]);
}

// go
init().catch(err => {
  document.getElementById('view').innerHTML = '<div class="empty"><div>Failed to start: ' + esc(err.message) + '</div></div>';
});
