'use strict';

/* ==========================================================================
   Sbobina — interfaccia (vanilla JS, senza dipendenze esterne)
   ========================================================================== */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const view = document.getElementById('view');

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const pad2 = (n) => String(n).padStart(2, '0');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/>',
  library: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v5.5h6.5M8 12.5h8M8 16.5h6"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1.5 14h5M9.5 8h5M17.5 16h5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
  play: '<path d="M7.5 4.8v14.4l12-7.2z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>',
  rotateCcw: '<path d="M3 12a9 9 0 1 0 2.8-6.5L3 8"/><path d="M3 3.5V8h4.5"/>',
  rotateCw: '<path d="M21 12a9 9 0 1 1-2.8-6.5L21 8"/><path d="M21 3.5V8h-4.5"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  arrowLeft: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  check: '<path d="m4.5 12.5 5 5L19.5 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  download: '<path d="M12 3v12M7.5 10.5 12 15l4.5-4.5M4.5 20h15"/>',
  share: '<path d="M12 16V4M8 8l4-4 4 4M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  copy: '<rect x="9" y="9" width="11.5" height="11.5" rx="2.2"/><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5"/>',
  trash: '<path d="M4 7h16M10 11v5M14 11v5M6.5 7l.8 12a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8L17.5 7M9 7V4.5h6V7"/>',
  pencil: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 6.5l3 3"/>',
  folder: '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.5 4.5l1.4 1.4M18.1 18.1l1.4 1.4M2.5 12h2M19.5 12h2M4.5 19.5l1.4-1.4M18.1 5.9l1.4-1.4"/>',
  moon: '<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5z"/>',
  monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M20 15v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4"/>',
  headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.5" y="13" width="4.5" height="7" rx="2"/><rect x="17" y="13" width="4.5" height="7" rx="2"/>',
  lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.2"/>',
  alert: '<path d="M12 3 2.5 20h19z"/><path d="M12 9.5v4.5M12 17v.2"/>',
  fileAudio: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9.5 17v-4l4-1v4"/><circle cx="8.5" cy="17" r="1.4"/><circle cx="12.5" cy="16" r="1.4"/>',
  wave: '<path d="M2 12h2M6 8v8M10 4v16M14 7v10M18 10v4M22 12h0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9.5 2.5v3.5M14.5 2.5v3.5M9.5 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 14.5H6M18 9.5h3.5M18 14.5h3.5"/>',
  locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/>',
  loader: '<path d="M12 3a9 9 0 1 0 9 9"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.8-3.5L3 10"/><path d="M3 4v6h6M4 13a8 8 0 0 0 14.8 3.5L21 14"/><path d="M21 20v-6h-6"/>',
  text: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  captions: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 11h4M7 15h6M14 11h3M15 15h2"/>',
  hash: '<path d="M9 4 7 20M17 4l-2 16M4 9h17M3 15h17"/>',
  braces: '<path d="M8 4c-2 0-2 2-2 4 0 1.5-.5 2.5-2 3 1.5.5 2 1.5 2 3 0 2 0 4 2 4M16 4c2 0 2 2 2 4 0 1.5.5 2.5 2 3-1.5.5-2 1.5-2 3 0 2 0 4-2 4"/>',
  fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="m21 16-5-5-7 7"/>',
  marker: '<path d="m9 11 4-4 5.5 5.5-4 4z"/><path d="m9 11-4 4v4h4l4-4M4 21h16"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  memory: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 7v10M12 7v10M17 7v10"/>',
  hardDrive: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15h18"/><circle cx="7" cy="11" r="0.8" fill="currentColor"/><circle cx="11" cy="11" r="0.8" fill="currentColor"/>',
  star: '<path d="m12 2.8 2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.7 6.1 20.9l1.2-6.6L2.5 9.7l6.6-.9z"/>',
  sparkle: '<path d="M12 3.2 13.6 8l4.8 1.6-4.8 1.6L12 16l-1.6-4.8L5.6 9.6 10.4 8z"/><path d="m18.6 15 .8 2.3 2.3.8-2.3.8-.8 2.3-.8-2.3-2.3-.8 2.3-.8z"/>',
  tag: '<path d="M20.6 13.4 12 22l-9-9V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.5a3 3 0 0 1 0 5.8M18 20a6 6 0 0 0-2-4.5"/>',
};

function icon(name, cls = '') {
  const paths = ICONS[name] || ICONS.info;
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/* --------------------------------------------------------------------------
   Formattazione e utilità
   -------------------------------------------------------------------------- */
const MODEL_NAMES = { tiny: 'Tiny', base: 'Base', small: 'Small', medium: 'Medium' };

function fmtDuration(sec) {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}
function fmtTimer(sec) {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  return `${pad2(Math.floor(sec / 3600))}:${pad2(Math.floor((sec % 3600) / 60))}:${pad2(sec % 60)}`;
}
function fmtBytes(n) {
  n = Number(n) || 0;
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(2).replace('.', ',')} GB`;
  if (n >= 1024 * 1024) return `${Math.max(0.1, n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}
function fmtEta(sec) {
  if (sec == null || !isFinite(sec)) return '';
  if (sec < 60) return `≈ ${Math.max(1, Math.round(sec))} s`;
  if (sec < 3600) return `≈ ${Math.round(sec / 60)} min`;
  return `≈ ${(sec / 3600).toFixed(1).replace('.', ',')} h`;
}
function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }
function normalize(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function debounce(fn, ms) {
  let t = null;
  return function debounced(...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), ms);
  };
}

const _dateLong = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
const _dateShort = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
const _monthShort = new Intl.DateTimeFormat('it-IT', { month: 'short' });
function _toDate(iso) { const d = new Date(iso); return isNaN(d.getTime()) ? null : d; }
function fmtDateLong(iso) { const d = _toDate(iso); return d ? _dateLong.format(d) : ''; }
function fmtDateShort(iso) { const d = _toDate(iso); return d ? _dateShort.format(d).replace('.', '') : ''; }

function langName(code) {
  if (!code) return 'Lingua non rilevata';
  const found = (state.meta?.languages || []).find((l) => l.code === code);
  return found ? found.name : String(code).toUpperCase();
}
function modelLabel(id) {
  const found = (state.meta?.models || []).find((m) => m.id === id);
  return found ? found.name : (MODEL_NAMES[id] || id || '—');
}
function speedLabel(rate) { return `${String(rate).replace('.', ',')}×`; }

/* --------------------------------------------------------------------------
   Stato
   -------------------------------------------------------------------------- */
const state = {
  meta: null,
  settings: {
    file_model: 'small', live_model: 'base', language: 'it', initial_prompt: '',
  vad_filter: true, audio_enhance: 'balanced', audio_device: null, theme: 'light', auto_scroll: true,
    live_interim: true, playback_rate: 1,
  },
  sessions: [],
  stats: null,
  route: { name: 'new' },
  job: null,
  live: null,
  liveError: null,
  sessionView: null,
  pendingPdf: null,
  uploadQueue: [],
  batch: null,
  facets: { subjects: [], tags: [] },
  groups: [],
  libGroupBySubject: false,
  libGroupByGroup: false,
};

let routeSeq = 0;
let cleanups = [];
let sessionAudioMemo = null;
function onCleanup(fn) { cleanups.push(fn); }
function disposeView() {
  const list = cleanups; cleanups = [];
  for (const fn of list) { try { fn(); } catch (e) { console.error(e); } }
  state.sessionView = null;
  liveViewState = null;
  if (liveSchemaState && liveSchemaState.timer) clearTimeout(liveSchemaState.timer);
  liveSchemaState = { timer: null, signature: null, fetched: null, lastFetch: 0 };
  jobRenderedCount = 0;
}
let liveViewState = null;
let liveSchemaState = { timer: null, signature: null, fetched: null, lastFetch: 0 };
let jobRenderedCount = 0;

/* --------------------------------------------------------------------------
   API
   -------------------------------------------------------------------------- */
async function api(path, options = {}) {
  let res;
  try {
    res = await fetch('/api' + path, options);
  } catch (e) {
    throw new Error('Il server locale non risponde. Riprova.');
  }
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    try { data = await res.json(); } catch (e) { data = null; }
  }
  if (!res.ok) {
    let msg = data && data.detail;
    if (Array.isArray(msg)) msg = msg.map((x) => x.msg || JSON.stringify(x)).join('; ');
    if (msg && typeof msg === 'object') msg = JSON.stringify(msg);
    throw new Error(msg || `Errore del server (${res.status})`);
  }
  return data;
}
function apiJSON(path, method, body) {
  return api(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
}

async function refreshMeta() {
  const m = await api('/meta');
  state.meta = m;
  if (m.stats) state.stats = m.stats;
  updateNavCount();
  return m;
}
async function refreshSessions() {
  const r = await api('/sessions');
  state.sessions = r.sessions || [];
  if (r.stats) state.stats = r.stats;
  if (r.facets) state.facets = r.facets;
  if (Array.isArray(r.groups)) state.groups = r.groups;
  updateNavCount();
  return r;
}
async function reloadGroups() {
  const r = await api('/groups');
  state.groups = r.groups || [];
  return state.groups;
}

/* --------------------------------------------------------------------------
   Tema
   -------------------------------------------------------------------------- */
function resolvedTheme() {
  const t = state.settings.theme || 'light';
  if (t === 'system') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return t === 'dark' ? 'dark' : 'light';
}
function updateThemeToggle() {
  const isLight = resolvedTheme() === 'light';
  const ic = $('#themeToggleIcon'), label = $('#themeToggleLabel');
  if (ic) ic.innerHTML = icon(isLight ? 'moon' : 'sun');
  if (label) label.textContent = isLight ? 'Tema scuro' : 'Tema chiaro';
  const btn = $('#themeToggle');
  if (btn) btn.setAttribute('aria-label', isLight ? 'Passa al tema scuro' : 'Passa al tema chiaro');
}
function applyTheme() {
  document.documentElement.dataset.theme = resolvedTheme();
  updateThemeToggle();
  if (state.sessionView && state.sessionView.drawWave) {
    try { state.sessionView.drawWave(); } catch (e) { /* noop */ }
  }
}

/* --------------------------------------------------------------------------
   Toast e modale
   -------------------------------------------------------------------------- */
function toast(message, kind = 'info', opts = {}) {
  const root = document.getElementById('toasts');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  const ic = kind === 'success' ? 'check' : kind === 'error' ? 'alert' : 'info';
  el.innerHTML = `<span class="toast-ic">${icon(ic)}</span><span class="toast-text"></span>`;
  $('.toast-text', el).textContent = message;
  if (opts.action && opts.action.label) {
    const act = document.createElement('button');
    act.className = 'toast-action';
    act.type = 'button';
    act.textContent = opts.action.label;
    act.addEventListener('click', () => { dismiss(); opts.action.onClick && opts.action.onClick(); });
    el.appendChild(act);
  }
  const close = document.createElement('button');
  close.className = 'toast-close';
  close.type = 'button';
  close.setAttribute('aria-label', 'Chiudi notifica');
  close.innerHTML = icon('x', 'xs');
  el.appendChild(close);
  let timer = null;
  const dismiss = () => {
    if (!el.isConnected) return;
    clearTimeout(timer);
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 200);
  };
  close.addEventListener('click', dismiss);
  root.appendChild(el);
  while (root.children.length > 4) root.firstElementChild.remove();
  timer = setTimeout(dismiss, opts.timeout || (kind === 'error' ? 7000 : 4200));
}

function confirmModal({ title, body, confirmLabel = 'Conferma', cancelLabel = 'Annulla', danger = false }) {
  return new Promise((resolve) => {
    const root = document.getElementById('modalRoot');
    root.innerHTML = `
      <div class="modal-backdrop" role="presentation">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
          <h3 id="modalTitle"></h3>
          <p></p>
          <div class="modal-actions">
            <button class="btn btn-ghost btn-cancel" type="button"></button>
            <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-confirm" type="button"></button>
          </div>
        </div>
      </div>`;
    $('#modalTitle', root).textContent = title;
    $('.modal p', root).textContent = body;
    const cancelBtn = $('.btn-cancel', root);
    const confirmBtn = $('.btn-confirm', root);
    cancelBtn.textContent = cancelLabel;
    confirmBtn.textContent = confirmLabel;
    const prevFocus = document.activeElement;
    let closed = false;
    const close = (value) => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      root.innerHTML = '';
      resolve(value);
      if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* noop */ } }
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(false); } };
    document.addEventListener('keydown', onKey);
    $('.modal-backdrop', root).addEventListener('mousedown', (e) => {
      if (e.target === e.currentTarget) close(false);
    });
    cancelBtn.addEventListener('click', () => close(false));
    confirmBtn.addEventListener('click', () => close(true));
    confirmBtn.focus();
  });
}

/* --------------------------------------------------------------------------
   Impostazioni: patch
   -------------------------------------------------------------------------- */
async function patchSettings(partial, opts = {}) {
  const previous = { ...state.settings };
  Object.assign(state.settings, partial);
  applyTheme();
  try {
    const res = await apiJSON('/settings', 'PATCH', partial);
    state.settings = res.settings;
    return state.settings;
  } catch (e) {
    state.settings = previous;
    applyTheme();
    toast(e.message, 'error');
    throw e;
  }
}

/* --------------------------------------------------------------------------
   Navigazione
   -------------------------------------------------------------------------- */
function parseHash() {
  const raw = (location.hash || '').replace(/^#\/?/, '').replace(/\/+$/, '');
  if (!raw) return { name: 'new' };
  const parts = raw.split('/');
  if (parts[0] === 'new') return { name: 'new' };
  if (parts[0] === 'live') return { name: 'live' };
  if (parts[0] === 'library') return { name: 'library' };
  if (parts[0] === 'guida') return { name: 'guide' };
  if (parts[0] === 'study') return { name: 'study' };
  if (parts[0] === 'ask') return { name: 'ask' };
  if (parts[0] === 'exam') return { name: 'exam' };
  if (parts[0] === 'settings') return { name: 'settings' };
  if (parts[0] === 'session' && parts[1]) {
    const id = decodeURIComponent(parts[1]);
    if (parts[2] === 'documento') return { name: 'session-doc', id };
    if (parts[2] === 'pdf') return { name: 'session-pdf', id };
    if (parts[2] === 'schema') return { name: 'session-schema', id };
    if (parts[2] === 'confronto') return { name: 'session-comparison', id };
    if (parts[2] === 'studio') {
      const tab = ['ripasso', 'domande', 'esercizi'].includes(parts[3]) ? parts[3] : 'ripasso';
      return { name: 'session-study', id, tab };
    }
    return { name: 'session', id };
  }
  return { name: 'notfound' };
}

function updateNav(route) {
  const map = {
    new: 'new', live: 'live', library: 'library',
    session: 'library', 'session-doc': 'library', 'session-pdf': 'library',
    'session-schema': 'library',
    'session-comparison': 'library',
    'session-study': 'library',
    study: 'study',
    ask: 'ask',
    exam: 'ask',
    guide: 'guide',
    settings: 'settings',
  };
  const active = map[route.name] || '';
  $$('.nav-item[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === active);
    if (el.dataset.nav === active) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
}
function updateNavCount() {
  const el = document.getElementById('navCount');
  if (!el) return;
  const n = (state.sessions || []).length;
  if (n > 0) { el.hidden = false; el.textContent = String(n); } else { el.hidden = true; }
}
function updateNavLive() {
  const el = document.getElementById('navLiveTag');
  if (!el) return;
  el.hidden = !(state.live && ['recording', 'paused', 'stopping'].includes(state.live.status));
}
function updateSidebarJob() {
  const el = document.getElementById('sidebarJob');
  if (!el) return;
  const j = state.job;
  const active = !!j && ['uploading', 'queued', 'decoding', 'transcribing'].includes(j.status);
  if (!active) { el.hidden = true; return; }
  el.hidden = false;
  const pct = Math.round((j.progress || 0) * 100);
  const name = document.getElementById('sidebarJobName');
  const bar = document.getElementById('sidebarJobBar');
  const pctEl = document.getElementById('sidebarJobPct');
  if (name) name.textContent = j.filename || 'Trascrizione in corso';
  if (bar) bar.style.width = pct + '%';
  if (pctEl) pctEl.textContent = pct + '%';
}

async function onRoute() {
  const seq = ++routeSeq;
  disposeView();
  const route = parseHash();
  if (sessionAudioMemo && (sessionAudioMemo.sid !== route.id || !['session', 'session-study'].includes(route.name))) {
    sessionAudioMemo = null;
  }
  state.route = route;
  updateNav(route);
  updateNavLive();
  updateSidebarJob();
  const main = document.getElementById('main');
  if (main) main.scrollTop = 0;
  try {
    if (route.name === 'new') await renderNewView(seq);
    else if (route.name === 'library') await renderLibraryView(seq);
    else if (route.name === 'session') await renderSessionView(seq, route.id);
    else if (route.name === 'session-doc') await renderSessionDocView(seq, route.id);
    else if (route.name === 'session-pdf') await renderSessionPdfView(seq, route.id);
    else if (route.name === 'session-schema') await renderSessionSchemaView(seq, route.id);
    else if (route.name === 'session-comparison') await renderSessionComparisonView(seq, route.id);
    else if (route.name === 'session-study') await renderSessionStudyView(seq, route.id, route.tab);
    else if (route.name === 'live') await renderLiveView(seq);
    else if (route.name === 'study') await renderStudyView(seq);
    else if (route.name === 'ask') await renderAskView(seq);
    else if (route.name === 'exam') await renderExamView(seq);
    else if (route.name === 'settings') await renderSettingsView(seq);
    else if (route.name === 'guide') renderGuideView(seq);
    else renderNotFound();
  } catch (err) {
    console.error(err);
    if (seq === routeSeq) renderViewError(err);
  }
}
function renderCurrentView() { return onRoute(); }

function loadingSkeleton() {
  return `<div class="skeleton-view">
    <div class="sk-line" style="width:120px"></div>
    <div class="sk-line sk-title"></div>
    <div class="sk-card"></div>
    <div class="sk-line" style="width:70%;margin-top:24px"></div>
    <div class="sk-line" style="width:52%"></div>
  </div>`;
}
function renderViewError(err) {
  view.innerHTML = `<div class="fatal">
    <div class="eyebrow" style="justify-content:center">Ops</div>
    <h1>Qualcosa non ha funzionato.</h1>
    <p>${esc(err && err.message ? err.message : 'Errore imprevisto.')}</p>
    <button class="btn btn-primary" id="btnReloadView" type="button">Riprova</button>
    <p style="margin-top:18px;font-size:12px">Se il problema continua, riavvia Sbobina.</p>
  </div>`;
  const b = document.getElementById('btnReloadView');
  if (b) b.addEventListener('click', () => onRoute());
}
function renderNotFound() {
  view.innerHTML = `<div class="fatal">
    <div class="eyebrow" style="justify-content:center">Pagina non trovata</div>
    <h1>Questa pagina non esiste.</h1>
    <p>Torna alla tua scrivania e scegli da dove iniziare.</p>
    <a class="btn btn-primary" href="#/new">Nuova sbobina</a>
  </div>`;
}

function renderGuideView(seq) {
  if (seq !== routeSeq) return;
  document.title = 'Guida passo passo · Sbobina';
  const steps = [
    {
      n: 1, ic: 'upload', title: 'Carica una lezione',
      body: `<p><b>Da dove comincio?</b> Nella barra a sinistra scegli <b>Nuova sbobina</b>. Trascina nella zona grande il file della lezione (MP4, MP3, WAV, M4A, WebM…), oppure fai clic sulla zona e scegli il file dal computer. Se hai anche le dispense del docente, premi prima <b>Allega anche un PDF</b> (facoltativo).</p>
        <p>Sbobina inizia da sola: vedi l’avanzamento e l’anteprima delle frasi. A fine lavoro si apre la sessione. Per registrare dal vivo scegli <b>Dal vivo</b> → <b>Inizia a registrare</b>; fermati con <b>Termina e salva</b>.</p>
        <div class="guide-do"><a class="btn btn-soft" href="#/new">Apri Nuova sbobina ${icon('arrowRight', 'sm')}</a><a class="btn btn-soft" href="#/live">Apri Dal vivo ${icon('arrowRight', 'sm')}</a></div>`,
    },
    {
      n: 2, ic: 'wave', title: 'Ascolta e correggi',
      body: `<p>Nella scheda <b>Trascrizione</b> fai clic su una <b>parola</b>: l’audio parte da lì. Il tasto grande con il triangolo è <b>Riproduci / Pausa</b>. <b>Segui la lettura</b> fa scorrere la pagina insieme alla parola accesa; se lo spegni la pagina resta ferma.</p>
        <p>Se una parola è sbagliata: <b>Modifica trascrizione</b> → correggi la frase → <b>Salva trascrizione</b> (oppure Ctrl+Invio). <b>Annulla</b> o Esc scarta le modifiche. La scheda <b>Documento</b> è un foglio separato dove puoi scrivere, incollare immagini e disegnare.</p>
        <p><b>Più persone nella lezione?</b> Premi <b>Riconosci chi parla</b> nella barra della Trascrizione: dopo qualche minuto ogni frase riceve un’etichetta colorata (Interlocutore 1, 2, …) e puoi filtrare per voce. Funziona anche per le sbobine fatte con <b>Dal vivo</b>. Le etichette sono automatiche e generiche (non sono nomi veri): controllale.</p>`,
    },
    {
      n: 3, ic: 'library', title: 'Studia con le schede',
      body: `<p>In alto nella sessione trovi le schede:</p>
        <ul class="guide-tabs"><li><b>Trascrizione</b> — il testo con audio, ricerca e correzioni. Resta solo la trascrizione.</li>
        <li><b>Studio</b> — con tre sotto-schede: <b>Ripasso</b> (Auto-spiegazione e Punti chiave), <b>Domande</b> (Punti da chiarire e Domande suggerite), <b>Esercizi</b>.</li>
        <li><b>Documento</b> — appunti liberi, immagini, colori e penna.</li>
        <li><b>PDF</b> — le dispense del docente, con penna, evidenziatore e note.</li>
        <li><b>Schema</b> — la mappa a frecce: si vede, si modifica e si salva.</li>
        <li><b>Confronto</b> — compare solo se c’è: contiene la dispensa annotata, le differenze e i file da scaricare.</li></ul>
        <p>Nella scheda <b>Studio → Ripasso</b> i <b>Punti chiave</b> sono frasi da ascoltare: un clic le fa ripartire.</p>`,
    },
    {
      n: 4, ic: 'download', title: 'Esporta e condividi',
      body: `<p>Il pulsante <b>Esporta</b> apre un menu: Testo semplice, SRT, WebVTT, Markdown, JSON, Schema di studio, Contesto per AI, <b>Sbobina completa (HTML)</b> e <b>Schema a frecce (SVG)</b>. Scegli quello che ti serve: il file va nella cartella <b>Download</b>.</p>
        <p><b>Per WhatsApp:</b> vai nella scheda <b>Confronto</b> → <b>Scarica dispensa annotata (PDF)</b> oppure <b>Condividi su WhatsApp</b> (apre la condivisione di sistema e scegli WhatsApp; se non è disponibile, scarica il PDF). Poi in WhatsApp premi la graffetta e allega il file. <b>Tutto in uno ZIP</b> mette insieme tutti i file; <b>Dispensa con audio</b> apre la versione con i tasti ▶.</p>`,
    },
    {
      n: 5, ic: 'info', title: 'Se qualcosa non torna',
      body: `<p>Rileggi qui il pulsante che ti interessa: sono tutti spiegati nella tabella qui sotto. Se un caricamento non parte, controlla che il file sia audio o video e riprova. Se la trascrizione è lenta, in <b>Impostazioni → Modello per i file</b> scegli una delle tre schede: <b>Veloce</b>, <b>Bilanciato</b> o <b>Qualità</b>.</p>
        <p>I tuoi file restano sul computer. Escono solo se scegli tu un’azione online (per esempio WhatsApp Web o il report HTML aperto nel browser).</p>`,
    },
  ];
  const buttonList = [
    ['Nuova sbobina', 'Carica un file audio/video e avvia la trascrizione (anche con un PDF facoltativo).'],
    ['Dal vivo', 'Registra quello che dici con il microfono: la sbobina compare mentre parli.'],
    ['Libreria', 'Tutte le tue sbobine, con ricerca, filtri e anteprime.'],
    ['Impostazioni', 'Modello, lingua (per ora italiano), migliora audio, microfono, tema e controllo del PC.'],
    ['Tema scuro', 'Cambia l’aspetto chiaro/scuro dell’app.'],
    ['Trascrizione', 'Testo sincronizzato con l’audio, ricerca e correzione.'],
    ['Studio', 'Tre sotto-schede: Ripasso (Auto-spiegazione e Punti chiave), Domande (Punti da chiarire e Domande suggerite), Esercizi.'],
    ['Documento', 'Editor libero: scrittura, formattazione, immagini e penna; si salva da solo. Con Penna → Gomma cancelli un tratto, con «Elimina selezione» il testo o l’immagine selezionati.'],
    ['PDF', 'Dispensa allegata, con penna, evidenziatore, gomma, note e pagine. La × elimina una singola nota di testo; la gomma cancella i tratti.'],
    ['Schema', 'Mappa a frecce della lezione: modificala, salvala, scarica SVG/JSON o importa un JSON.'],
    ['Confronto', 'Dispensa annotata e tutte le differenze audio↔dispensa; compare solo se il confronto è disponibile.'],
    ['Riproduci / Pausa', 'Avvia o ferma l’ascolto. Spazio fa la stessa cosa.'],
    ['Segui la lettura', 'La pagina scorre seguendo la parola accesa. Clicca per attivare/disattivare.'],
    ['Modifica trascrizione', 'Correggi una frase. Poi «Salva trascrizione» (Ctrl+Invio); «Annulla» scarta.'],
    ['Riconosci chi parla', 'Assegna ogni frase a un interlocutore (Interlocutore 1, 2, …) con chip colorati; poi filtra per voce. Anche per il live.'],
    ['Esporta', 'Menu dei formati da scaricare: TXT, SRT, VTT, Markdown, JSON, schema studio, contesto AI, HTML completo, SVG.'],
    ['Copia testo', 'Mette tutto il testo della trascrizione negli appunti.'],
    ['Scarica audio', 'Scarica il WAV (migliorato se hai scelto un profilo audio).'],
    ['Modifica schema', 'Apre l’editor dei testi dei riquadri e delle etichette.'],
    ['Scarica sorgente JSON / Importa JSON', 'Porta via o riporta il sorgente dello schema: stessa sorgente → stesso SVG.'],
    ['Scarica dispensa annotata (PDF)', 'Scarica il PDF con le pagine verdi «Dall’ascolto» e i riquadri arancio.'],
    ['Condividi su WhatsApp', 'Apre la condivisione di sistema col PDF; se non c’è, scarica il PDF da allegare.'],
    ['Dispensa con audio', 'Apre la dispensa interattiva: tasti ▶ accanto agli argomenti. Funziona anche offline.'],
    ['Tutto in uno ZIP', 'Scarica tutti i file del confronto in un unico archivio.'],
    ['Pulisci / Annulla', '«Pulisci» rimuove la formattazione, non il testo. Per cancellare: «Elimina selezione» per il testo selezionato, «Gomma» per i tratti, «Annulla tratto» per l’ultimo tratto, «Pulisci penna» per tutti. Nel PDF: gomma per i tratti, × per una nota, «Pulisci pagina» per tutta la pagina.'],
  ];
  const faqs = [
    ['Come faccio a sapere chi ha detto cosa?', 'Nella scheda <b>Trascrizione</b> premi <b>Riconosci chi parla</b>. Dopo qualche minuto (una volta per sbobina) ogni frase mostra Interlocutore 1, 2… e puoi filtrare per voce. Funziona anche per le registrazioni Dal vivo. Le etichette sono automatiche e generiche: possono sbagliare.'],
    ['Ho sentito una parola sbagliata. La posso correggere?', 'Sì. Scheda <b>Trascrizione</b> → <b>Modifica trascrizione</b> → correggi la frase → <b>Salva trascrizione</b>. I tempi delle parole vengono ridistribuiti e la correzione resta anche dopo il riavvio. La copia nel Documento resta separata.'],
    ['Come ascolto una parte precisa?', 'Fai clic sulla parola o sulla frase dalla quale vuoi ripartire. Puoi anche trascinare la forma d’onda, usare ← / → per 5 secondi, o scrivere nella ricerca.'],
    ['Cos’è la scheda Confronto e perché non la vedo?', 'La scheda Confronto esiste solo per le sbobine che hanno un confronto audio↔dispensa: contiene la dispensa annotata e i file pronti da scaricare.'],
    ['Come mando la dispensa su WhatsApp?', 'Apri <b>Confronto</b> → <b>Scarica dispensa annotata (PDF)</b>. Apri WhatsApp, graffetta → allega il file dalla cartella Download. Oppure <b>Condividi su WhatsApp</b>: apre la condivisione di sistema; se non disponibile, scarica il PDF con il messaggio.'],
    ['Dove finiscono i file scaricati?', 'Nella cartella <b>Download</b> del computer. Se il browser chiede dove salvare, scegli tu la cartella.'],
    ['Lo schema si può rifare o spostare?', 'Sì. Nella scheda Schema: <b>Scarica sorgente JSON</b>, poi in un’altra sessione <b>Importa JSON</b>. Il server rigenera l’SVG dallo stesso JSON. Spiegazione completa: docs/SCHEMA_REPRODUCIBILE.md.'],
    ['Tutto questo resta offline?', 'Sì: audio, trascrizioni, modelli e confronti stanno nel tuo computer (Windows: %LOCALAPPDATA%\\Sbobbinatrice). Solo le azioni che scegli tu (per esempio WhatsApp Web o il report HTML in rete) richiedono internet.'],
    ['Ho sbagliato a scegliere il modello: devo rifare tutto?', 'No. In <b>Impostazioni</b> puoi cambiare modello file/live e audio. Per nuove trascrizioni vale subito; quelle già fatte restano come sono.'],
  ];
  view.innerHTML = `<div class="guide-view">
    <header class="guide-hero">
      <div class="eyebrow">Guida passo passo · per chi inizia</div>
      <h1 class="display">Sbobina, <span class="hl">spiegata semplice.</span></h1>
      <p class="guide-lead">Non serve sapere come funziona dentro. Segui questi cinque passi nell’ordine; nella tabella sotto trovi il significato di <b>ogni pulsante</b>. Puoi tornare qui quando vuoi dalla barra a sinistra.</p>
    </header>
    <div class="guide-steps">
      ${steps.map((s) => `<section class="guide-step"><div class="gs-num">${s.n}</div><div class="gs-body"><div class="gs-title"><span class="gs-ic">${icon(s.ic)}</span><h2>${esc(s.title)}</h2></div>${s.body}</div></section>`).join('')}
    </div>
    <section class="guide-panel" id="pulsanti">
      <h2 class="guide-h2">Tutti i pulsanti, uno per uno</h2>
      <p class="guide-lead small">Qui puoi cercare il nome del pulsante che hai davanti. Le parole in <b>grassetto</b> sono quelle scritte nei tasti.</p>
      <div class="guide-buttons">
        ${buttonList.map(([name, desc]) => `<div class="guide-button"><code>${esc(name)}</code><span>${esc(desc)}</span></div>`).join('')}
      </div>
    </section>
    <section class="guide-panel">
      <h2 class="guide-h2">Domande frequenti</h2>
      ${faqs.map(([q, a]) => `<details class="guide-faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}
    </section>
    <div class="guide-footer-links">
      <a class="btn btn-primary" href="#/new">Inizia una nuova sbobina ${icon('arrowRight', 'sm')}</a>
      <a class="btn btn-soft" href="#/library">Vai alla Libreria</a>
      <a class="btn btn-soft" href="#/settings">Apri Impostazioni</a>
    </div>
    <p class="guide-credit">Guida scritta per chi non ha sviluppato Sbobina · versione 1.21.0 · aggiornata il 20 dicembre 2026.</p>
  </div>`;
}

/* --------------------------------------------------------------------------
   HOME
   -------------------------------------------------------------------------- */
function recentCardHTML(s) {
  return `<a class="recent-card" href="#/session/${encodeURIComponent(s.id)}">
    <div class="rc-top"><span>${s.source_kind === 'live' ? 'Dal vivo' : 'Da file'}</span><span class="rc-dur">${fmtDuration(s.duration)}</span></div>
    <h3 class="rc-title">${esc(s.title)}</h3>
    <p class="rc-excerpt">${esc(s.excerpt || 'Trascrizione pronta da riascoltare.')}</p>
    <div class="rc-meta"><span>${esc(fmtDateShort(s.created_at))}</span><span>·</span><span>${esc(langName(s.language))}</span></div>
  </a>`;
}

function homeHTML() {
  const recent = (state.sessions || []).slice(0, 3);
  return `<div class="home">
    <header class="home-hero">
      <div class="eyebrow">Sbobbinatrice locale</div>
      <h1 class="display">Dall'audio alla <span class="hl">sbobina</span>,<br><span class="h1-soft">senza perdere il filo.</span></h1>
      <p class="hero-sub">Carica una lezione registrata o accendi il microfono: Sbobina la trascrive sul tuo computer e la sincronizza parola per parola con l'audio.</p>
    </header>
    <div class="home-grid">
      <div class="dropzone" id="dropzone" role="button" tabindex="0" aria-label="Trascina qui un file audio o video, oppure premi Invio per scegliere un file dal computer">
        <div class="dz-orb" aria-hidden="true">${icon('upload')}</div>
        <div class="dz-title">Trascina qui il tuo file</div>
        <p class="dz-or">oppure <span class="dz-link">scegli dal computer</span></p>
        <p class="dz-batch-hint">${icon('captions', 'xs')} Puoi scegliere anche più file: li trascrivo in sequenza.</p>
        <div class="dz-formats" aria-hidden="true">${['MP4', 'MP3', 'WAV', 'M4A', 'WEBM', 'FLAC', 'OGG', 'MOV'].map((f) => `<span class="dz-format">${f}</span>`).join('')}</div>
        <p class="dz-note"><strong>${esc(modelLabel(state.settings.file_model))}</strong> · funziona offline, sul tuo PC</p>
        <div class="dz-pdf" id="dzPdfRow">
          <button class="dz-pdf-btn" id="btnPendingPdf" type="button">${icon('fileText', 'xs')} Allega anche un PDF <span class="opt">· facoltativo</span></button>
          <span id="pendingPdfChip">${pendingPdfChipHTML()}</span>
        </div>
        ${hwLineHTML()}
      </div>
      <aside class="live-card">
        <div class="live-card-art" aria-hidden="true"><span class="ring"></span><span class="ring"></span><span class="ring"></span><div class="mic-orb">${icon('mic')}</div></div>
        <div>
          <h3>La lezione è<br>proprio adesso?</h3>
          <p>Accendi il microfono: la sbobina compare mentre parli, frase dopo frase.</p>
          <a class="btn" href="#/live">Registra dal vivo ${icon('arrowRight', 'sm')}</a>
        </div>
      </aside>
    </div>
    ${recent.length ? `<section class="home-section">
      <div class="section-head"><h2 class="section-title">Riprendi da qui</h2><a class="section-link" href="#/library">Tutta la libreria →</a></div>
      <div class="recent-grid">${recent.map(recentCardHTML).join('')}</div>
    </section>` : ''}
    <div class="features">
      <div class="feature"><span class="feature-ic">${icon('locate')}</span><div><h4>Sincronizzata all'ascolto</h4><p>Clicca una frase per riascoltarla: la trascrizione segue l'audio parola per parola.</p></div></div>
      <div class="feature"><span class="feature-ic">${icon('lock')}</span><div><h4>Privata per davvero</h4><p>Audio, trascrizioni e modelli restano sul tuo computer. Nessun account, nessun cloud.</p></div></div>
      <div class="feature"><span class="feature-ic">${icon('download')}</span><div><h4>Esporta come vuoi</h4><p>TXT, SRT, VTT, Markdown o JSON: pronta per appunti, sottotitoli o studio.</p></div></div>
    </div>
    <a class="home-guide-callout" href="#/guida">
      <span class="hgc-ic">${icon('info')}</span>
      <span class="hgc-text"><strong>Prima volta? Non sai da dove iniziare?</strong><span>Apri la guida passo passo: spiega ogni pulsante in parole semplici.</span></span>
      <span class="hgc-go">Apri la guida ${icon('arrowRight', 'sm')}</span>
    </a>
  </div>`;
}

function pendingPdfChipHTML() {
  const f = state.pendingPdf;
  if (!f) return '';
  return `<span class="dz-pdf-chip">${icon('fileText', 'xs')} ${esc(f.name)} <button type="button" class="dz-pdf-remove" id="btnRemovePendingPdf" aria-label="Rimuovi PDF">${icon('x', 'xs')}</button></span>`;
}

function hwLineHTML() {
  const hw = state.meta?.hardware;
  if (!hw) return '';
  const rec = hw.recommended || {};
  const gpu = (hw.gpus && hw.gpus.length) ? 'GPU non usata per Whisper' : 'nessuna GPU';
  return `<p class="dz-hw">${icon('cpu', 'xs')} Controllo del PC: ${hw.threads} thread · ${String(hw.ram_total_gb).replace('.', ',')} GB RAM · ${gpu} → ${esc(modelLabel(rec.file_model || state.settings.file_model))} per i file</p>`;
}

function wireHomeView() {
  const dz = $('#dropzone');
  if (!dz) return;
  const input = document.getElementById('fileInput');
  dz.addEventListener('click', (e) => {
    if (e.target.closest('.dz-pdf')) return;
    input.click();
  });
  dz.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
  });
  const pdfBtn = $('#btnPendingPdf');
  if (pdfBtn) pdfBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/pdf,.pdf';
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      if (!/\.pdf$/i.test(f.name)) { toast('Scegli un file PDF.', 'error'); return; }
      state.pendingPdf = f;
      refreshPendingPdfUI();
      toast(`PDF allegato: ${f.name}`, 'success', { timeout: 2200 });
    });
    inp.click();
  });
  dz.addEventListener('click', (e) => {
    const rm = e.target.closest('#btnRemovePendingPdf');
    if (!rm) return;
    e.preventDefault();
    e.stopPropagation();
    state.pendingPdf = null;
    refreshPendingPdfUI();
  });
  let dragDepth = 0;
  dz.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; dz.classList.add('dragging'); });
  dz.addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
  dz.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dz.classList.remove('dragging'); });
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepth = 0;
    dz.classList.remove('dragging');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) queueFiles(files);
  });
}

function refreshPendingPdfUI() {
  const chip = document.getElementById('pendingPdfChip');
  if (chip) chip.innerHTML = pendingPdfChipHTML();
}

async function renderNewView(seq) {
  try { await refreshSessions(); } catch (e) { /* la home resta utilizzabile */ }
  if (seq !== routeSeq) return;
  if (state.job) { renderJobView(); return; }
  view.innerHTML = homeHTML();
  wireHomeView();
  document.title = 'Nuova sbobina · Sbobina';
}

/* --------------------------------------------------------------------------
   Job: caricamento file e trascrizione con avanzamento
   -------------------------------------------------------------------------- */
let jobPollTimer = null;
let jobPollToken = 0;
let uploadToken = 0;

function jobSegHTML(seg) {
  return `<article class="seg"><span class="seg-time">${fmtDuration(seg.start)}</span><p class="seg-text">${esc(seg.text || '')}</p></article>`;
}
function jobEtaText(j) {
  if (j.status === 'uploading') return '';
  if (j.status === 'done') return '';
  if (j.eta_seconds != null) {
    const eta = fmtEta(j.eta_seconds);
    if (eta) return `${eta} rimanenti`;
  }
  if (j.status === 'transcribing') return 'calcolo del tempo…';
  return '';
}
function jobSpeedText(j) {
  if (j.status !== 'transcribing' || j.speed == null) return '';
  return `${String(j.speed).replace('.', ',')}× tempo reale`;
}
function jobFileSub(j) {
  const parts = [];
  if (j.size != null) parts.push(fmtBytes(j.size));
  if (j.model) parts.push('Modello ' + modelLabel(j.model));
  if (j.duration) parts.push(fmtDuration(j.duration));
  return parts.join(' · ');
}

function queueFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
  if (!files.length) {
    toast('I file scelti sono vuoti. Scegline altri.', 'error');
    return;
  }
  if (state.job && ['uploading', 'queued', 'decoding', 'transcribing'].includes(state.job.status)) {
    toast('C’è già una trascrizione in corso: aspetta che finisca oppure annullala.', 'error');
    return;
  }
  if (files.length === 1) {
    state.uploadQueue = [];
    state.batch = null;
    state.job = null;
    handleFile(files[0]);
    return;
  }
  if (state.pendingPdf) {
    state.pendingPdf = null;
    refreshPendingPdfUI();
    toast('Con più file il PDF non viene allegato: per una dispensa carica una lezione sola o aggiungi il PDF dalla sessione.', 'info', { timeout: 5500 });
  }
  state.job = null;
  state.batch = { total: files.length, processed: 0, succeeded: [], failed: [] };
  state.uploadQueue = files.slice(1);
  handleFile(files[0]);
}

function finishUploadBatch() {
  const b = state.batch;
  if (!b) return;
  state.batch = null;
  state.uploadQueue = [];
  state.job = null;
  jobPollToken++;
  clearTimeout(jobPollTimer);
  updateSidebarJob();
  const ok = b.succeeded.length;
  const bad = b.failed.length;
  const parts = [plural(ok, 'sbobina pronta', 'sbobine pronte')];
  if (bad) {
    const names = b.failed.map((x) => '«' + (x.name || 'file') + '»').slice(0, 3).join(', ');
    parts.push(plural(bad, 'non riuscita', 'non riuscite') + (names ? ' — ' + names : ''));
  }
  toast('Sequenza conclusa: ' + parts.join(' · ') + '.', bad ? 'info' : 'success', {
    timeout: bad ? 12000 : 7000,
    action: { label: 'Apri libreria', onClick: () => { location.hash = '#/library'; } },
  });
  if (state.route.name === 'new') location.hash = '#/library';
}

async function continueBatchAfterTerminal(j) {
  const b = state.batch;
  if (!b) return false;
  const title = j.title || j.filename || 'Sbobina';
  if (j.status === 'done') {
    b.processed += 1;
    if (j.session_id) b.succeeded.push({ id: j.session_id, title });
    state.job = null;
    jobPollToken++;
    clearTimeout(jobPollTimer);
    updateSidebarJob();
    try { await refreshSessions(); } catch (e) { /* noop */ }
    if (state.uploadQueue.length) {
      toast(`Sbobina ${b.processed} di ${b.total} pronta: «${title}»`, 'success', { timeout: 2600 });
      handleFile(state.uploadQueue.shift());
    } else {
      finishUploadBatch();
    }
    return true;
  }
  if (j.status === 'error') {
    b.processed += 1;
    b.failed.push({ name: j.filename || title, error: j.error || 'Errore sconosciuto' });
    state.job = null;
    jobPollToken++;
    clearTimeout(jobPollTimer);
    updateSidebarJob();
    if (state.uploadQueue.length) {
      toast(`File non riuscito: «${title}». Passo al successivo.`, 'error', { timeout: 5000 });
      handleFile(state.uploadQueue.shift());
    } else {
      finishUploadBatch();
    }
    return true;
  }
  if (j.status === 'cancelled') {
    state.batch = null;
    state.uploadQueue = [];
    toast('Sequenza annullata: la coda è stata fermata.', 'info');
    if (state.route.name === 'new') onRoute();
    return true;
  }
  return false;
}

function jobHTML() {
  const j = state.job || {};
  const isError = j.status === 'error';
  const isUploading = j.status === 'uploading';
  const active = !['error', 'cancelled', 'done'].includes(j.status);
  const pct = Math.round(clamp(Number(j.progress) || 0, 0, 1) * 100);
  const etaTx = jobEtaText(j);
  const spTx = jobSpeedText(j);
  const segs = j.segments || [];
  const heading = isError ? 'Qualcosa non ha<br><em>funzionato.</em>'
    : isUploading ? 'Sto caricando<br><em>il tuo file.</em>'
      : 'La tua sbobina<br><em>sta prendendo forma.</em>';
  const eyebrow = isError ? 'Trascrizione interrotta' : isUploading ? 'Un attimo…' : 'Sbobina in arrivo';
  const errorBlock = isError ? `<div class="job-error-card" role="alert">
      <span>${icon('alert')}</span>
      <div>
        <h3>Non riesco a completare la trascrizione</h3>
        <p>${esc(j.error || 'Errore sconosciuto.')}</p>
        <div class="job-error-actions">
          <button class="btn btn-primary btn-sm" id="btnJobRetry" type="button">Scegli un altro file</button>
          <button class="btn btn-ghost btn-sm" id="btnJobDismiss" type="button">Chiudi</button>
        </div>
      </div>
    </div>` : '';
  const preview = isError ? '' : `<div class="job-preview">
      <div class="job-preview-head">
        <h3>Anteprima in diretta</h3>
        <span class="job-live-badge" id="jobLiveBadge"><span class="live-dot"></span> ${isUploading ? 'in preparazione' : 'in arrivo'}</span>
      </div>
      <div class="job-segments transcript" id="jobSegments">
        ${segs.length ? segs.map(jobSegHTML).join('') : `<div class="job-empty" id="jobEmpty">${icon('wave', 'sm')} <span>La sbobina comparirà qui, frase dopo frase.</span></div>`}
      </div>
    </div>`;
  return `<div class="job-view" id="jobView">
    <div class="eyebrow">${eyebrow}</div>
    <h1 class="display job-title">${heading}</h1>
    ${state.batch ? `<div class="job-batch" id="jobBatch" role="status">${icon('captions', 'sm')} <span><strong>Sequenza: file ${Math.min(state.batch.processed + 1, state.batch.total)} di ${state.batch.total}</strong>${state.uploadQueue.length ? ` · ${state.uploadQueue.length} in coda` : ''}</span></div>` : ''}
    ${errorBlock}
    <div class="job-file-card" ${isError ? 'hidden' : ''}>
      <div class="job-file-row">
        <div class="job-file-icon">${icon('fileAudio', 'lg')}</div>
        <div class="job-file-main">
          <div class="job-file-name">${esc(j.filename || 'File')}</div>
          <div class="job-file-sub" id="jobFileSub">${esc(jobFileSub(j))}</div>
        </div>
        <div class="job-actions">${active ? `<button class="btn btn-ghost btn-sm" id="btnCancelJob" type="button">${state.batch ? 'Annulla coda' : 'Annulla'}</button>` : ''}</div>
      </div>
      <div class="progress ${isUploading ? 'indeterminate' : ''}" id="jobProgress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <div class="progress-fill" id="jobBar" style="width:${pct}%"></div>
      </div>
      <div class="job-stats">
        <span class="job-stage" id="jobStage">${esc(j.stage || '')}</span>
        <span class="job-sep" id="jobEtaSep" ${etaTx ? '' : 'hidden'}>·</span>
        <span class="job-eta" id="jobEta" ${etaTx ? '' : 'hidden'}>${esc(etaTx)}</span>
        <span class="job-sep" id="jobSpeedSep" ${spTx ? '' : 'hidden'}>·</span>
        <span class="job-speed" id="jobSpeed" ${spTx ? '' : 'hidden'}>${esc(spTx)}</span>
        <span class="job-pct" id="jobPct">${pct}%</span>
      </div>
    </div>
    ${preview}
  </div>`;
}

function renderJobView() {
  if (!state.job) return;
  view.innerHTML = jobHTML();
  jobRenderedCount = (state.job.segments || []).length;
  document.title = 'Sbobina in arrivo · Sbobina';
  wireJobView();
  updateSidebarJob();
}

function wireJobView() {
  const cancel = $('#btnCancelJob');
  if (cancel) cancel.addEventListener('click', cancelJob);
  const retry = $('#btnJobRetry');
  if (retry) retry.addEventListener('click', () => {
    state.job = null;
    updateSidebarJob();
    onRoute().then(() => {
      const input = document.getElementById('fileInput');
      if (input) input.click();
    });
  });
  const dismiss = $('#btnJobDismiss');
  if (dismiss) dismiss.addEventListener('click', () => {
    state.job = null;
    jobPollToken++;
    clearTimeout(jobPollTimer);
    updateSidebarJob();
    onRoute();
  });
}

async function cancelJob() {
  const j = state.job;
  if (!j || !j.job_id) return;
  const b = $('#btnCancelJob');
  if (b) { b.disabled = true; b.textContent = 'Annullamento…'; }
  try {
    await api(`/jobs/${j.job_id}/cancel`, { method: 'POST' });
    if (state.batch) {
      state.uploadQueue = [];
      state.batch.stopping = true;
    }
  } catch (e) {
    toast(e.message, 'error');
    if (b) { b.disabled = false; b.textContent = 'Annulla'; }
  }
}

function updateJobView() {
  const j = state.job;
  if (!j) return;
  if (state.route.name !== 'new') return;
  if (!$('#jobView')) { renderJobView(); return; }
  if (j.status === 'error') { renderJobView(); return; }
  const pct = Math.round(clamp(Number(j.progress) || 0, 0, 1) * 100);
  const bar = $('#jobBar'); if (bar) bar.style.width = pct + '%';
  const prog = $('#jobProgress');
  if (prog) {
    prog.classList.toggle('indeterminate', j.status === 'uploading');
    prog.setAttribute('aria-valuenow', String(pct));
  }
  const stage = $('#jobStage'); if (stage) stage.textContent = j.stage || '';
  const pctEl = $('#jobPct'); if (pctEl) pctEl.textContent = pct + '%';
  const etaTx = jobEtaText(j), spTx = jobSpeedText(j);
  const eta = $('#jobEta'), etaSep = $('#jobEtaSep'), speed = $('#jobSpeed'), speedSep = $('#jobSpeedSep');
  if (eta) { eta.textContent = etaTx; eta.hidden = !etaTx; }
  if (etaSep) etaSep.hidden = !etaTx;
  if (speed) { speed.textContent = spTx; speed.hidden = !spTx; }
  if (speedSep) speedSep.hidden = !spTx;
  const sub = $('#jobFileSub'); if (sub) sub.textContent = jobFileSub(j);
  const segs = j.segments || [];
  if (segs.length > jobRenderedCount) {
    const cont = $('#jobSegments');
    if (cont) {
      const empty = $('#jobEmpty');
      if (empty) empty.remove();
      cont.insertAdjacentHTML('beforeend', segs.slice(jobRenderedCount).map(jobSegHTML).join(''));
    }
    jobRenderedCount = segs.length;
  }
}

function startJobPolling() {
  clearTimeout(jobPollTimer);
  const token = ++jobPollToken;
  const poll = async () => {
    if (token !== jobPollToken) return;
    const j = state.job;
    if (!j || !j.job_id) return;
    let upd;
    try {
      upd = await api(`/jobs/${j.job_id}?from=${(j.segments || []).length}`);
    } catch (err) {
      if (token !== jobPollToken) return;
      state.job.status = 'error';
      state.job.error = err.message || 'Errore di rete.';
      state.job.stage = 'Errore';
      updateJobView();
      updateSidebarJob();
      onJobTerminal();
      return;
    }
    if (token !== jobPollToken || !state.job) return;
    const cur = state.job;
    if (upd.segments && upd.segments.length) cur.segments.push(...upd.segments);
    for (const k of Object.keys(upd)) { if (k !== 'segments') cur[k] = upd[k]; }
    updateJobView();
    updateSidebarJob();
    if (['done', 'error', 'cancelled'].includes(cur.status)) { onJobTerminal(); return; }
    jobPollTimer = setTimeout(poll, 420);
  };
  poll();
}

async function onJobTerminal() {
  const j = state.job;
  if (!j) return;
  if (await continueBatchAfterTerminal(j)) return;
  if (j.status === 'done') {
    const sid = j.session_id, title = j.title || 'Sbobina';
    jobPollToken++;
    clearTimeout(jobPollTimer);
    state.job = null;
    updateSidebarJob();
    try { await refreshSessions(); } catch (e) { /* noop */ }
    if (state.route.name === 'new') {
      toast(`Sbobina pronta: «${title}»`, 'success', { timeout: 3200 });
      location.hash = '#/session/' + encodeURIComponent(sid);
    } else {
      toast(`Sbobina pronta: «${title}»`, 'success', {
        timeout: 7500,
        action: { label: 'Apri', onClick: () => { location.hash = '#/session/' + encodeURIComponent(sid); } },
      });
    }
  } else if (j.status === 'error') {
    updateJobView();
    updateSidebarJob();
  } else if (j.status === 'cancelled') {
    state.job = null;
    jobPollToken++;
    clearTimeout(jobPollTimer);
    updateSidebarJob();
    toast('Trascrizione annullata', 'info');
    if (state.route.name === 'new') onRoute();
  }
}

async function handleFile(file) {
  if (!file) return;
  if (!file.size) { toast('Il file è vuoto. Scegline un altro.', 'error'); return; }
  const token = ++uploadToken;
  jobPollToken++;
  clearTimeout(jobPollTimer);
  state.job = {
    status: 'uploading', phase: 'uploading', stage: 'Carico il file…', progress: 0,
    filename: file.name, size: file.size, segments: [], segment_count: 0,
    eta_seconds: null, speed: null, model: state.settings.file_model,
    title: '', error: null, duration: null,
  };
  updateSidebarJob();
  const onNew = state.route.name === 'new';
  if (onNew) renderJobView();
  let res;
  try {
    const fd = new FormData();
    fd.append('file', file, file.name);
    if (state.pendingPdf) fd.append('pdf', state.pendingPdf, state.pendingPdf.name);
    res = await fetch('/api/files/transcribe', { method: 'POST', body: fd });
  } catch (e) {
    if (token !== uploadToken) return;
    state.job.status = 'error';
    state.job.error = 'Non riesco a caricare il file: il server locale non risponde.';
    if (state.route.name === 'new') renderJobView();
    updateSidebarJob();
    if (state.batch) await onJobTerminal();
    return;
  }
  if (token !== uploadToken) return;
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  if (!res.ok) {
    let msg = data && data.detail;
    if (Array.isArray(msg)) msg = msg.map((x) => x.msg || '').join('; ');
    state.job.status = 'error';
    state.job.stage = 'Errore';
    state.job.error = (typeof msg === 'string' && msg) ? msg : `Il server ha risposto con un errore (${res.status}).`;
    if (state.route.name === 'new') renderJobView();
    updateSidebarJob();
    if (state.batch) await onJobTerminal();
    return;
  }
  // snapshot iniziale del job
  state.job = { ...data, segments: data.segments || [] };
  state.pendingPdf = null;
  if (state.route.name === 'new') renderJobView();
  updateSidebarJob();
  startJobPolling();
}

/* --------------------------------------------------------------------------
   LIBRERIA
   -------------------------------------------------------------------------- */
const SESSION_PALETTE = ['#c49a25', '#3f7d63', '#4b6cb7', '#a95b8b', '#b9693a', '#6c6a9c', '#3d8b9d', '#7e7a62'];
const SPEAKER_PALETTE = ['#e6f1df', '#fde8d1', '#dfedf9', '#f4e1f2', '#f7edc4', '#ece8dd'];
const LISTEN_LABELS = { to_listen: 'Da ascoltare', listened: 'Ascoltato' };

function validHexColor(v) { return (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())) ? v.trim().toLowerCase() : ''; }
function sessionListenStatus(s) { return s && s.listen_status === 'listened' ? 'listened' : 'to_listen'; }
function sessionGroups(s) {
  const ids = Array.isArray(s && s.group_ids) ? s.group_ids : [];
  const byId = new Map((state.groups || []).map((g) => [g.id, g]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
function speakerColorHex(session, sp) {
  const saved = session && session.speaker_colors && session.speaker_colors[String(sp)];
  return validHexColor(saved) || validHexColor(SPEAKER_PALETTE[((Number(sp) % SPEAKER_PALETTE.length) + SPEAKER_PALETTE.length) % SPEAKER_PALETTE.length]);
}
function speakerInkColor(hex) {
  const h = validHexColor(hex).slice(1);
  if (!h) return '';
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) > 155 ? '#29251d' : '#fffdf6';
}

function libraryCardHTML(s) {
  const d = _toDate(s.created_at);
  const day = d ? d.getDate() : '·';
  const month = d ? _monthShort.format(d).replace('.', '').toUpperCase() : '';
  const kind = s.source_kind === 'live'
    ? `<span class="lib-kind-live">${icon('mic', 'xs')} Dal vivo</span>`
    : `${icon('fileAudio', 'xs')} ${esc((s.source_name || 'File').slice(0, 42))}`;
  const color = validHexColor(s.color);
  const listen = sessionListenStatus(s);
  const colorDot = color ? `<span class="lib-color-dot" style="background:${color}" aria-hidden="true"></span>` : '';
  return `<div class="lib-card${color ? ' has-color' : ''}" data-id="${esc(s.id)}" role="link" tabindex="0" draggable="true" aria-label="Apri ${esc(s.title)}" title="Trascina su un gruppo per aggiungerla"${color ? ` style="--session-color:${color}"` : ''}>
    <div class="lib-date"><div class="day">${esc(day)}</div><div class="month">${esc(month)}</div></div>
    <div class="lib-body">
      <h3 class="lib-title">${colorDot}${esc(s.title)}</h3>
      ${libraryGroupMembershipHTML(s)}
      <p class="lib-excerpt">${esc(s.excerpt || 'Sbobina pronta da riascoltare.')}</p>
      ${libraryOrgHTML(s)}
      <div class="lib-meta">
        <span>${icon('clock')} ${fmtDuration(s.duration)}</span>
        <span>${icon('globe')} ${esc(langName(s.language))}</span>
        <span>${icon('text')} ${s.word_count || 0} parole</span>
        <span>${kind}</span>
        <button class="listen-pill ${listen}" type="button" data-listen-toggle="${esc(s.id)}" title="Cambia stato di ascolto">${listen === 'listened' ? icon('check', 'xs') + ' Ascoltato' : 'Da ascoltare'}</button>
      </div>
    </div>
    <div class="lib-actions">
      <span class="lib-open" aria-hidden="true">Apri ${icon('arrowRight', 'xs')}</span>
      <button class="icon-btn lib-del" type="button" data-del="${esc(s.id)}" aria-label="Elimina ${esc(s.title)}" title="Elimina sbobina">${icon('trash', 'sm')}</button>
    </div>
  </div>`;
}

function libraryOrgHTML(s) {
  const subject = (s.subject || '').trim();
  const tags = Array.isArray(s.tags) ? s.tags : [];
  return `<div class="lib-org">
    ${subject ? `<span class="org-subject">${icon('folder', 'xs')} ${esc(subject)}</span>` : ''}
    ${tags.map((t) => `<span class="org-tag">#${esc(t)}</span>`).join('')}
  </div>`;
}

function libraryGroupMembershipHTML(s) {
  const groups = sessionGroups(s);
  if (!groups.length) return '';
  const multiple = groups.length > 1;
  const label = multiple ? `Fa parte di ${groups.length} gruppi` : 'Fa parte del gruppo';
  const items = groups.map((g) => {
    const color = validHexColor(g.color) || '#c49a25';
    const count = Number.isFinite(Number(g.count)) ? Number(g.count)
      : (state.sessions || []).filter((x) => (x.group_ids || []).includes(g.id)).length;
    return `<span class="lib-group-membership-item" style="--group-color:${color}">${icon('folder', 'xs')} <span class="lib-group-membership-name">${esc(g.name)}</span><span class="lib-group-membership-count">· ${plural(count, 'sbobina', 'sbobine')}</span></span>`;
  }).join('');
  return `<div class="lib-group-membership">
    <span class="lib-group-membership-label">${esc(label)}</span>
    <span class="lib-group-membership-items">${items}</span>
  </div>`;
}

function libraryListHTML(list) {
  if (!list.length) return `<div class="lib-empty-filter">Nessuna sbobina corrisponde alla ricerca.</div>`;
  return list.map(libraryCardHTML).join('');
}

function libraryGroupedHTML(list) {
  if (!list.length) return `<div class="lib-empty-filter">Nessuna sbobina corrisponde alla ricerca.</div>`;
  const groups = new Map();
  for (const s of list) {
    const key = (s.subject || '').trim() || 'Senza materia';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const names = Array.from(groups.keys()).sort((a, b) => (
    (a === 'Senza materia' ? 1 : 0) - (b === 'Senza materia' ? 1 : 0) || a.localeCompare(b, 'it')
  ));
  return names.map((name) => `<section class="lib-group">
    <div class="lib-group-head"><h3>${esc(name)}</h3><span class="lib-group-count">${plural(groups.get(name).length, 'sbobina', 'sbobine')}</span></div>
    <div class="lib-group-cards">${groups.get(name).map(libraryCardHTML).join('')}</div>
  </section>`).join('');
}

function libraryGroupedByGroupHTML(list) {
  if (!list.length) return `<div class="lib-empty-filter">Nessuna sbobina corrisponde alla ricerca.</div>`;
  const groups = new Map();
  const byId = new Map((state.groups || []).map((g) => [g.id, g]));
  for (const s of list) {
    const ids = (Array.isArray(s.group_ids) ? s.group_ids : []).filter((id) => byId.has(id));
    if (!ids.length) {
      const k = '__none__';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(s);
    } else {
      for (const id of ids) {
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(s);
      }
    }
  }
  const groupName = (key) => (key === '__none__' ? 'Senza gruppo' : ((byId.get(key) || {}).name || ''));
  const order = Array.from(groups.keys()).sort((a, b) => (a === '__none__' ? 1 : 0) - (b === '__none__' ? 1 : 0)
    || groupName(a).localeCompare(groupName(b), 'it'));
  return order.map((key) => {
    const g = byId.get(key);
    const name = g ? g.name : 'Senza gruppo';
    const swatch = g ? `<span class="lib-group-dot" style="background:${validHexColor(g.color) || '#c49a25'}"></span>` : '';
    return `<section class="lib-group lib-group-by-group" data-group="${esc(key)}">
      <div class="lib-group-head">${g ? '<span class="lib-group-kind">Gruppo</span>' : ''}<h3>${swatch}${esc(name)}</h3><span class="lib-group-count">${plural(groups.get(key).length, 'sbobina', 'sbobine')}</span></div>
      <div class="lib-group-cards">${groups.get(key).map(libraryCardHTML).join('')}</div>
    </section>`;
  }).join('');
}

function emptyLibraryHTML() {
  return `<div class="empty-state">
    <svg class="empty-art" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <rect x="25" y="12" width="70" height="94" rx="12" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="1.5"/>
      <rect x="36" y="27" width="48" height="5" rx="2.5" fill="var(--line-strong)"/>
      <rect x="36" y="40" width="34" height="5" rx="2.5" fill="var(--line)"/>
      <g transform="translate(36 56)" fill="var(--accent-strong)">
        <rect x="0" y="12" width="4" height="10" rx="2"/><rect x="8" y="6" width="4" height="22" rx="2"/>
        <rect x="16" y="0" width="4" height="34" rx="2"/><rect x="24" y="8" width="4" height="18" rx="2"/>
        <rect x="32" y="13" width="4" height="8" rx="2"/><rect x="40" y="4" width="4" height="26" rx="2"/>
      </g>
      <rect x="36" y="98" width="24" height="5" rx="2.5" fill="var(--line)" transform="translate(0 -4)"/>
    </svg>
    <h3>La tua libreria è ancora vuota.</h3>
    <p>Carica la prima registrazione oppure accendi il microfono: la sbobina resterà qui, sul tuo computer.</p>
    <a class="btn btn-primary btn-lg" href="#/new">Crea la prima sbobina ${icon('arrowRight', 'sm')}</a>
  </div>`;
}

function libraryHTML() {
  const sessions = state.sessions || [];
  const st = state.stats || { count: sessions.length, total_duration: 0, total_bytes: 0 };
  const facets = state.facets || { subjects: [], tags: [] };
  const groups = state.groups || [];
  const statusCounts = { to_listen: 0, listened: 0 };
  let noGroupCount = 0;
  for (const s of sessions) {
    statusCounts[sessionListenStatus(s)] += 1;
    if (!(Array.isArray(s.group_ids) && s.group_ids.length)) noGroupCount += 1;
  }
  const head = `<header class="page-head">
    <div>
      <div class="eyebrow">Archivio</div>
      <h1 class="display">La tua <span class="hl">libreria</span>.</h1>
      <p class="hero-sub">Tutte le sbobine salvate sul tuo computer, pronte da riascoltare.</p>
    </div>
    <div class="page-head-actions">
      <button class="btn btn-soft" id="btnImportShare" type="button">${icon('upload', 'sm')} Importa pacchetto condiviso</button>
      <input id="shareImportInput" type="file" accept=".zip,.sbobina" hidden>
      <a class="btn btn-primary" href="#/new">${icon('plus', 'sm')} Nuova sbobina</a>
    </div>
  </header>`;
  if (!sessions.length) return `<div class="library">${head}${emptyLibraryHTML()}</div>`;
  const statLine = `${plural(st.count ?? sessions.length, 'sbobina', 'sbobine')} · ${fmtDuration(st.total_duration || 0)} di ascolto · ${fmtBytes(st.total_bytes || 0)}`;
  return `<div class="library">
    ${head}
    <div class="lib-toolbar">
      <label class="search-box">${icon('search', 'sm')}<input id="libSearch" type="text" placeholder="Cerca per titolo o contenuto…" aria-label="Cerca nella libreria"></label>
      <span class="lib-stats" id="libStats">${statLine}</span>
    </div>
    <div class="lib-filters" id="libFilters">
      <label class="lib-filter"><span>Materia</span>
        <select id="libSubject" class="lib-select" aria-label="Filtra per materia">
          <option value="">Tutte le materie</option>
          ${(facets.subjects || []).map((f) => `<option value="${esc(f.name)}">${esc(f.name)} · ${f.count}</option>`).join('')}
        </select>
      </label>
      <label class="lib-filter"><span>Tag</span>
        <select id="libTag" class="lib-select" aria-label="Filtra per tag">
          <option value="">Tutti i tag</option>
          ${(facets.tags || []).map((f) => `<option value="${esc(f.name)}">#${esc(f.name)} · ${f.count}</option>`).join('')}
        </select>
      </label>
      <label class="lib-filter"><span>Stato</span>
        <select id="libStatus" class="lib-select" aria-label="Filtra per stato di ascolto">
          <option value="">Tutti gli stati</option>
          <option value="to_listen">Da ascoltare · ${statusCounts.to_listen}</option>
          <option value="listened">Ascoltato · ${statusCounts.listened}</option>
        </select>
      </label>
      <label class="lib-filter"><span>Gruppo</span>
        <select id="libGroupFilter" class="lib-select" aria-label="Filtra per gruppo">
          <option value="">Tutti i gruppi</option>
          ${groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)} · ${g.count || 0}</option>`).join('')}
          <option value="none">Senza gruppo · ${noGroupCount}</option>
        </select>
      </label>
      <button class="lib-group-btn" id="libGroup" type="button" aria-pressed="false">${icon('folder', 'sm')} <span>Raggruppa per materia</span></button>
      <button class="lib-group-btn" id="libGroupByGroup" type="button" aria-pressed="false">${icon('folder', 'sm')} <span>Raggruppa per gruppo</span></button>
      <button class="lib-group-btn" id="btnManageGroups" type="button">${icon('pencil', 'sm')} <span>Gestisci gruppi</span></button>
    </div>
    ${groups.length ? `<div class="lib-drop-groups" id="libDropGroups" aria-label="Gruppi: trascina qui una sbobina per aggiungerla">
      <span class="lib-drop-label">${icon('folder', 'sm')} Trascina una sbobina su un gruppo</span>
      <div class="lib-drop-targets">${groups.map((g) => `<div class="lib-drop-target" data-drop-group="${esc(g.id)}" style="--group-color:${validHexColor(g.color) || '#c49a25'}" title="Trascina qui una sbobina; clic per filtrare">
        <span class="lib-group-dot" style="background:${validHexColor(g.color) || '#c49a25'}"></span><span>${esc(g.name)}</span><span class="lib-drop-count">${g.count || 0}</span></div>`).join('')}</div>
    </div>` : ''}
    <div class="lib-list" id="libList">${libraryListHTML(sessions)}</div>
  </div>`;
}

function wireLibraryView() {
  const importBtn = document.getElementById('btnImportShare');
  const importInput = document.getElementById('shareImportInput');
  if (importBtn && importInput) {
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      const old = importBtn.innerHTML;
      importBtn.disabled = true;
      importBtn.innerHTML = `${icon('loader', 'spin')} Importo…`;
      const fd = new FormData();
      fd.append('file', file, file.name);
      try {
        const res = await api('/share/import', { method: 'POST', body: fd });
        importInput.value = '';
        toast(`Sbobina importata: ${res.title || 'pronta'}`, 'success', {
          timeout: 6500,
          action: { label: 'Apri', onClick: () => { location.hash = '#/session/' + encodeURIComponent(res.session_id); } },
        });
        await refreshSessions();
        await onRoute();
      } catch (err) {
        toast(err.message || 'Importazione del pacchetto non riuscita', 'error');
        importBtn.disabled = false;
        importBtn.innerHTML = old;
        importInput.value = '';
      }
    });
  }
  const list = document.getElementById('libList');
  if (!list) return;
  const search = document.getElementById('libSearch');
  const subjectSel = document.getElementById('libSubject');
  const tagSel = document.getElementById('libTag');
  const statusSel = document.getElementById('libStatus');
  const groupFilter = document.getElementById('libGroupFilter');
  const groupBtn = document.getElementById('libGroup');
  const groupByGroupBtn = document.getElementById('libGroupByGroup');
  const manageGroupsBtn = document.getElementById('btnManageGroups');
  const renderList = () => {
    const q = normalize(search ? search.value.trim() : '');
    const subject = subjectSel ? subjectSel.value : '';
    const tag = tagSel ? tagSel.value : '';
    const status = statusSel ? statusSel.value : '';
    const group = groupFilter ? groupFilter.value : '';
    const filtered = (state.sessions || []).filter((s) => {
      if (subject && (s.subject || '') !== subject) return false;
      if (tag && !(s.tags || []).includes(tag)) return false;
      if (status && sessionListenStatus(s) !== status) return false;
      if (group === 'none' && (s.group_ids || []).length) return false;
      if (group && group !== 'none' && !(s.group_ids || []).includes(group)) return false;
      if (!q) return true;
      const hay = [s.title, s.excerpt, s.source_name, s.subject, ...(s.tags || []), ...sessionGroups(s).map((g) => g.name)]
        .map((v) => normalize(v || '')).join(' ');
      return hay.includes(q);
    });
    list.innerHTML = state.libGroupByGroup ? libraryGroupedByGroupHTML(filtered)
      : state.libGroupBySubject ? libraryGroupedHTML(filtered) : libraryListHTML(filtered);
    if (groupBtn) {
      groupBtn.classList.toggle('is-active', state.libGroupBySubject);
      groupBtn.setAttribute('aria-pressed', state.libGroupBySubject ? 'true' : 'false');
    }
    if (groupByGroupBtn) {
      groupByGroupBtn.classList.toggle('is-active', state.libGroupByGroup);
      groupByGroupBtn.setAttribute('aria-pressed', state.libGroupByGroup ? 'true' : 'false');
    }
  };
  if (search) search.addEventListener('input', debounce(renderList, 100));
  if (subjectSel) subjectSel.addEventListener('change', renderList);
  if (tagSel) tagSel.addEventListener('change', renderList);
  if (statusSel) statusSel.addEventListener('change', renderList);
  if (groupFilter) groupFilter.addEventListener('change', renderList);
  if (groupBtn) groupBtn.addEventListener('click', () => {
    state.libGroupBySubject = !state.libGroupBySubject;
    if (state.libGroupBySubject) state.libGroupByGroup = false;
    renderList();
  });
  if (groupByGroupBtn) groupByGroupBtn.addEventListener('click', () => {
    state.libGroupByGroup = !state.libGroupByGroup;
    if (state.libGroupByGroup) state.libGroupBySubject = false;
    renderList();
  });
  if (manageGroupsBtn) manageGroupsBtn.addEventListener('click', async () => {
    const changed = await groupsManagerModal();
    if (changed) { try { await refreshSessions(); } catch (e) { /* noop */ } await onRoute(); }
  });
  let libDragId = null;
  const dropTargets = $$('.lib-drop-target');
  const dropBar = document.getElementById('libDropGroups');
  const clearDropHighlight = () => $$('.lib-drop-target.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
  async function addSessionToGroup(sid, gid) {
    const s = (state.sessions || []).find((x) => x.id === sid);
    const g = (state.groups || []).find((x) => x.id === gid);
    if (!s || !g) return;
    if ((s.group_ids || []).includes(gid)) {
      toast('«' + s.title + '» è già nel gruppo «' + g.name + '»', 'success', { timeout: 1800 });
      return;
    }
    try {
      const ids = [...new Set([...(s.group_ids || []), gid])];
      await apiJSON('/sessions/' + encodeURIComponent(sid), 'PATCH', { group_ids: ids });
      toast('«' + s.title + '» aggiunta a «' + g.name + '»', 'success', { timeout: 1800 });
      await refreshSessions();
      await onRoute();
    } catch (err) {
      toast(err.message || 'Non sono riuscito ad aggiungere la sbobina al gruppo', 'error');
    }
  }
  if (dropBar) {
    for (const target of dropTargets) {
      target.addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; target.classList.add('is-drag-over'); });
      target.addEventListener('dragleave', (e) => { if (!target.contains(e.relatedTarget)) target.classList.remove('is-drag-over'); });
      target.addEventListener('drop', async (e) => {
        e.preventDefault();
        target.classList.remove('is-drag-over');
        const sid = libDragId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
        libDragId = null;
        await addSessionToGroup(sid, target.dataset.dropGroup);
      });
      target.addEventListener('click', () => {
        if (!groupFilter) return;
        groupFilter.value = target.dataset.dropGroup;
        renderList();
      });
    }
  }
  list.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.lib-card');
    if (!card) return;
    libDragId = card.dataset.id;
    card.classList.add('is-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', card.dataset.id);
    }
  });
  list.addEventListener('dragend', () => {
    libDragId = null;
    $$('.lib-card.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
    clearDropHighlight();
  });
  renderList();

  list.addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { e.preventDefault(); e.stopPropagation(); await deleteSessionFlow(del.dataset.del); return; }
    const listenBtn = e.target.closest('[data-listen-toggle]');
    if (listenBtn) { e.preventDefault(); e.stopPropagation(); await toggleListenStatus(listenBtn.dataset.listenToggle); return; }
    const card = e.target.closest('.lib-card');
    if (card) location.hash = '#/session/' + encodeURIComponent(card.dataset.id);
  });
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('.lib-card');
    if (card && e.target === card) { e.preventDefault(); location.hash = '#/session/' + encodeURIComponent(card.dataset.id); }
  });
}

async function toggleListenStatus(id) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return;
  const next = sessionListenStatus(s) === 'listened' ? 'to_listen' : 'listened';
  try {
    const r = await apiJSON('/sessions/' + encodeURIComponent(id), 'PATCH', { listen_status: next });
    s.listen_status = (r.session && r.session.listen_status) || next;
    if (Array.isArray(state.sessions)) {
      const idx = state.sessions.findIndex((x) => x.id === id);
      if (idx >= 0 && r.summary) state.sessions[idx] = { ...state.sessions[idx], ...r.summary };
    }
    toast(next === 'listened' ? 'Segnato come ascoltato' : 'Segnato come da ascoltare', 'success', { timeout: 1500 });
    await onRoute();
  } catch (e) {
    toast(e.message || 'Non sono riuscito a cambiare lo stato', 'error');
  }
}

async function deleteSessionFlow(id) {
  const s = state.sessions.find((x) => x.id === id);
  const title = s ? s.title : 'questa sbobina';
  const ok = await confirmModal({
    title: 'Eliminare la sbobina?',
    body: `«${title}» e il suo audio verranno rimossi per sempre dal tuo computer. L'operazione non si può annullare.`,
    confirmLabel: 'Elimina',
    cancelLabel: 'Annulla',
    danger: true,
  });
  if (!ok) return;
  try {
    await api('/sessions/' + encodeURIComponent(id), { method: 'DELETE' });
    toast('Sbobina eliminata', 'success', { timeout: 2200 });
    await refreshSessions();
    if (state.route.name === 'library' || state.route.name === 'new') onRoute();
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function renderLibraryView(seq) {
  try { await refreshSessions(); } catch (e) { /* mostra quello che abbiamo */ }
  if (seq !== routeSeq) return;
  view.innerHTML = libraryHTML();
  wireLibraryView();
  document.title = 'Libreria · Sbobina';
}

/* --------------------------------------------------------------------------
   PIANO DI RIPASSO
   -------------------------------------------------------------------------- */
function studyDayLabel(iso, todayIso) {
  const d = _toDate(String(iso || '') + 'T00:00:00');
  if (!d) return String(iso || '');
  const base = d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long' });
  const t = todayIso ? _toDate(todayIso + 'T00:00:00') : null;
  if (!t) return base;
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
  if (diff === 0) return 'Oggi · ' + base;
  if (diff === 1) return 'Domani · ' + base;
  if (diff < 0) return `In ritardo di ${-diff} ${-diff === 1 ? 'giorno' : 'giorni'} · ` + base;
  return `Tra ${diff} ${diff === 1 ? 'giorno' : 'giorni'} · ` + base;
}

function studyTaskHTML(t) {
  const sid = encodeURIComponent(t.session_id || '');
  return `<article class="study-task${t.done ? ' is-done' : ''}" data-task-id="${esc(t.id)}">
    <button class="study-check" type="button" data-study-done="${esc(t.id)}" aria-pressed="${t.done ? 'true' : 'false'}" title="${t.done ? 'Segna come da fare' : 'Segna come fatto'}" aria-label="${t.done ? 'Attività completata: segna come da fare' : 'Segna questa attività come fatta'}">${t.done ? icon('check', 'sm') : ''}</button>
    <div class="study-task-main">
      <div class="study-task-meta"><span class="study-kind">${esc(t.title || 'Ripasso')}</span><span class="study-mins">≈ ${Number(t.estimated_minutes) || 5} min</span>${t.unclear_count ? `<span class="study-unclear">${t.unclear_count} ${t.unclear_count === 1 ? 'punto' : 'punti'} «?» aperti</span>` : ''}</div>
      <h3 class="study-task-title"><a href="#/session/${sid}">${esc(t.session_title || 'Sbobina')}</a></h3>
      <p class="study-task-detail">${esc(t.detail || '')}</p>
    </div>
  </article>`;
}

function studyViewHTML(plan) {
  const tasks = Array.isArray(plan.tasks) ? plan.tasks : [];
  const exam = plan.exam_date || '';
  const prog = plan.progress || { done: 0, total: 0 };
  const pct = prog.total ? Math.round(100 * prog.done / prog.total) : 0;
  const days = plan.days_left;
  const head = `<header class="page-head study-head">
    <div><div class="eyebrow">Studio</div><h1 class="display">Piano di <span class="hl">ripasso</span>.</h1>
      <p class="hero-sub">Inserisci la data obiettivo (esame, presentazione, colloquio, consegna di lavoro…): Sbobina distribuisce le tue sbobine in ripassi progressivi fino a quel giorno, con attività da spuntare.</p></div>
    <div class="study-date-box">
      <label class="study-date-label" for="studyExamDate">Data obiettivo</label>
      <input class="input study-date-input" id="studyExamDate" type="date" value="${esc(exam)}" min="${esc(plan.today || '')}">
      <button class="btn btn-primary btn-sm" id="btnStudyExam" type="button">${exam ? 'Aggiorna data' : 'Crea piano'}</button>
      ${exam ? '<button class="btn btn-ghost btn-sm" id="btnStudyClear" type="button">Rimuovi data</button>' : ''}
    </div>
  </header>`;
  if (!exam) {
    return `<div class="study-page">${head}
      <div class="study-empty"><h2>Quando è la scadenza?</h2><p>Scegli una data qui sopra: il piano comincia subito e si adatta ai giorni che mancano. Nessun dato esce dal tuo PC.</p></div>
    </div>`;
  }
  if (plan.expired) {
    return `<div class="study-page">${head}
      <div class="study-empty"><h2>La data obiettivo è passata</h2><p>Inserisci una nuova data sopra per creare un nuovo piano.</p></div>
    </div>`;
  }
  const dayText = days === 0 ? 'Oggi' : days === 1 ? 'Domani' : `Tra ${days} giorni`;
  const groups = new Map();
  for (const t of tasks) {
    if (!groups.has(t.due_date)) groups.set(t.due_date, []);
    groups.get(t.due_date).push(t);
  }
  const dates = Array.from(groups.keys()).sort();
  const taskList = dates.map((day) => `<section class="study-day${day === plan.today ? ' is-today' : ''}">
    <div class="study-day-head"><h2>${esc(studyDayLabel(day, plan.today))}</h2><span class="study-day-count">${groups.get(day).length} ${groups.get(day).length === 1 ? 'attività' : 'attività'}</span></div>
    <div class="study-day-tasks">${groups.get(day).map(studyTaskHTML).join('')}</div>
  </section>`).join('');
  return `<div class="study-page">${head}
    <section class="study-summary" aria-label="Riepilogo del piano">
      <div class="study-summary-top"><div><div class="eyebrow no-rule">Obiettivo</div><b class="study-exam-date">${esc(exam)}</b></div><span class="study-countdown">${esc(dayText)}</span></div>
      <div class="study-progress"><span style="width:${pct}%"></span></div>
      <div class="study-progress-text">${prog.done} / ${prog.total} attività completate · ${pct}%</div>
    </section>
    <div id="studyTasks">${tasks.length ? taskList : '<div class="study-empty"><h2>Nessuna attività</h2><p>Creando delle sbobine compariranno qui i ripassi.</p></div>'}</div>
  </div>`;
}

function wireStudyView(plan) {
  const dateInput = $('#studyExamDate');
  const saveBtn = $('#btnStudyExam');
  const clearBtn = $('#btnStudyClear');
  async function saveExamDate(value) {
    if (saveBtn) saveBtn.disabled = true;
    try {
      await apiJSON('/study/exam-date', 'PUT', { exam_date: value });
      toast(value ? 'Piano di ripasso aggiornato' : 'Data obiettivo rimossa', 'success', { timeout: 1800 });
      await onRoute();
    } catch (err) {
      toast(err.message || 'Non sono riuscito a salvare la data', 'error');
      if (saveBtn) saveBtn.disabled = false;
    }
  }
  if (saveBtn) saveBtn.addEventListener('click', () => {
    if (!dateInput || !dateInput.value) { if (dateInput) dateInput.focus(); toast('Scegli la data obiettivo', 'error'); return; }
    saveExamDate(dateInput.value);
  });
  if (dateInput) dateInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveBtn && saveBtn.click(); } });
  if (clearBtn) clearBtn.addEventListener('click', async () => {
    if (!window.confirm('Rimuovere la data obiettivo e azzerare le attività completate?')) return;
    await saveExamDate(null);
  });
  const tasksEl = $('#studyTasks');
  if (tasksEl) tasksEl.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-study-done]');
    if (!b) return;
    const task = (plan.tasks || []).find((t) => t.id === b.dataset.studyDone);
    if (!task) return;
    b.disabled = true;
    try {
      await apiJSON('/study/done', 'POST', { task_id: task.id, done: !task.done });
      toast(task.done ? 'Attività riaperta' : 'Attività completata', 'success', { timeout: 1600 });
      await onRoute();
    } catch (err) {
      b.disabled = false;
      toast(err.message || 'Non sono riuscito ad aggiornare l’attività', 'error');
    }
  });
}

async function renderStudyView(seq) {
  view.innerHTML = loadingSkeleton();
  try {
    const r = await api('/study/plan');
    if (seq !== routeSeq) return;
    view.innerHTML = studyViewHTML(r.plan || {});
    wireStudyView(r.plan || {});
    document.title = 'Piano di ripasso · Sbobina';
  } catch (err) {
    if (seq === routeSeq) renderViewError(err);
  }
}

/* --------------------------------------------------------------------------
   CHAT ED ESAMI — locale, con fonti
   -------------------------------------------------------------------------- */
let askHistory = [];

function supportTabsHTML(active) {
  return `<nav class="study-tabs support-tabs" aria-label="Chat ed esami">
    <a class="study-tab${active === 'ask' ? ' is-active' : ''}" href="#/ask"${active === 'ask' ? ' aria-current="page"' : ''}>${icon('search', 'sm')}<span>Chiedi</span></a>
    <a class="study-tab${active === 'exam' ? ' is-active' : ''}" href="#/exam"${active === 'exam' ? ' aria-current="page"' : ''}>${icon('star', 'sm')}<span>Esame simulato</span></a>
  </nav>`;
}

function chatResultHTML(r) {
  const href = '#/session/' + encodeURIComponent(r.session_id || '');
  return `<li class="chat-result">
    <div class="chat-result-head"><a href="${href}">${esc(r.session_title || 'Sbobina')}</a><span class="chat-time">${esc(r.timestamp || '')}</span></div>
    <p class="chat-result-text">${esc(r.text || '')}</p>
    <a class="chat-result-link" href="${href}">Apri nella sbobina ${icon('arrowRight', 'xs')}</a>
  </li>`;
}

function chatMessageHTML(m) {
  if (m.role === 'user') {
    return `<div class="chat-msg chat-user"><div class="chat-who">Tu</div><div class="chat-bubble">${esc(m.text || '')}</div></div>`;
  }
  if (m.error) return `<div class="chat-msg chat-bot"><div class="chat-who">Sbobina</div><div class="chat-bubble chat-error">${esc(m.error)}</div></div>`;
  const d = m.data || {};
  const results = Array.isArray(d.results) ? d.results : [];
  return `<div class="chat-msg chat-bot"><div class="chat-who">Sbobina</div><div class="chat-bubble">
    <p class="chat-lead">${esc(d.message || '')}</p>
    ${results.length ? `<ol class="chat-results">${results.map(chatResultHTML).join('')}</ol>` : ''}
    <p class="chat-note">${esc(d.note || '')}</p>
  </div></div>`;
}

function askViewHTML() {
  const sessions = state.sessions || [];
  const options = `<option value="">Tutte le sbobine</option>` + sessions.map((s) => `<option value="${esc(s.id)}">${esc(s.title || 'Senza titolo')}</option>`).join('');
  return `<div class="ask-view">
    <header class="page-head"><div><div class="eyebrow">Chiedi alle sbobine</div><h1 class="display">Una domanda. <span class="hl">Le fonti.</span></h1>
      <p class="hero-sub">Scrivi quello che vuoi capire: Sbobina cerca nelle tue trascrizioni e ti mostra i passaggi pertinenti, con titolo e minuto. Tutto offline.</p></div></header>
    ${supportTabsHTML('ask')}
    <form class="ask-form" id="askForm" autocomplete="off">
      <div class="ask-scope-row"><label class="field"><span>Cerca in</span><select class="select" id="askScope">${sessions.length ? options : '<option value="">Nessuna sbobina</option>'}</select></label></div>
      <div class="ask-input-row">
        <input class="input" id="askQuestion" type="text" maxlength="1200" placeholder="Es. Quali sono i tipi di memoria?" aria-label="La tua domanda">
        <button class="btn btn-primary" id="btnAsk" type="submit" ${sessions.length ? '' : 'disabled'}>${icon('search', 'sm')} Cerca</button>
      </div>
    </form>
    <div class="chat-log" id="chatLog" aria-live="polite">${askHistory.map(chatMessageHTML).join('')}</div>
    <p class="ask-foot">${icon('info', 'xs')} Ricerca locale nelle trascrizioni: risponde citando i passaggi, non è un modello generativo. ${sessions.length ? '' : 'Prima carica una <a href="#/new">nuova sbobina</a>.'}</p>
  </div>`;
}

function wireAskView() {
  const form = $('#askForm'), input = $('#askQuestion'), scope = $('#askScope'), log = $('#chatLog'), btn = $('#btnAsk');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const question = (input.value || '').trim();
    if (!question) { input.focus(); return; }
    askHistory.push({ role: 'user', text: question });
    log.insertAdjacentHTML('beforeend', chatMessageHTML(askHistory[askHistory.length - 1]));
    input.value = '';
    const old = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = `${icon('loader', 'spin')} Cerco…`;
    try {
      const res = await apiJSON('/chat', 'POST', { question, session_id: scope.value || null, limit: 5 });
      askHistory.push({ role: 'assistant', data: res });
      log.insertAdjacentHTML('beforeend', chatMessageHTML(askHistory[askHistory.length - 1]));
    } catch (err) {
      const item = { role: 'assistant', error: err.message || 'Ricerca non riuscita' };
      askHistory.push(item);
      log.insertAdjacentHTML('beforeend', chatMessageHTML(item));
      toast(item.error, 'error');
    } finally {
      btn.disabled = false; btn.innerHTML = old;
      log.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      input.focus();
    }
  });
}

async function renderAskView(seq) {
  view.innerHTML = loadingSkeleton();
  try { await refreshSessions(); } catch (e) { /* uso state.sessions se presente */ }
  if (seq !== routeSeq) return;
  view.innerHTML = askViewHTML();
  wireAskView();
  document.title = 'Chiedi alle sbobine · Sbobina';
}

function examQuestionHTML(q, i) {
  const isMultiple = q.type === 'multiple';
  const opts = isMultiple ? (q.options || []).map((o, j) => `<label class="exam-option"><input type="radio" name="exam-${i}" value="${j}"><span>${esc(o)}</span></label>`).join('') : '';
  return `<fieldset class="exam-q exam-q-${isMultiple ? 'multiple' : 'open'}" data-exam-index="${i}">
    <legend class="exam-q-legend"><span class="exam-qnum">${i + 1}</span><span class="exam-qkind">${esc(q.kind_label || (isMultiple ? 'Scelta multipla' : 'Domanda aperta'))}</span></legend>
    <p class="exam-prompt">${esc(q.prompt || '')}</p>
    <p class="exam-source">${esc(q.session_title || '')} · ${esc(q.timestamp || '')}</p>
    ${isMultiple ? `<div class="exam-options">${opts}</div><p class="exam-answer" hidden>${icon('check', 'xs')} Risposta corretta: <b>${esc((q.options || [])[q.correct_index] || '')}</b>. ${esc(q.explanation || '')}</p>` : `<textarea class="exam-open" data-exam-open="${i}" rows="3" placeholder="Scrivi la tua risposta… (non viene valutata automaticamente)" aria-label="Risposta alla domanda ${i + 1}"></textarea><details class="exam-reference" hidden><summary>Passaggio di riferimento</summary><p>${esc(q.reference || 'Nessun passaggio di riferimento.')}</p></details>`}
  </fieldset>`;
}

function examSetupHTML() {
  const sessions = state.sessions || [];
  return `<div class="exam-page">
    <header class="page-head"><div><div class="eyebrow">Simulazione</div><h1 class="display">Mettiti <span class="hl">alla prova</span>.</h1>
      <p class="hero-sub">Una simulazione locale costruita dalle tue sbobine: domande a scelta multipla e domande aperte, con correzione e passaggio di riferimento.</p></div></header>
    ${supportTabsHTML('exam')}
    ${sessions.length ? `<section class="exam-setup" id="examSetup">
      <div class="exam-config-row">
        <label class="field"><span>Sbobine</span><select class="select" id="examScope"><option value="">Tutte le sbobine</option>${sessions.map((s) => `<option value="${esc(s.id)}">${esc(s.title || 'Senza titolo')}</option>`).join('')}</select></label>
        <label class="field"><span>Numero di domande</span><select class="select" id="examCount"><option value="5">5</option><option value="10">10</option><option value="15">15</option></select></label>
        <button class="btn btn-primary" id="btnExamStart" type="button">${icon('star', 'sm')} Genera simulazione</button>
      </div>
      <p class="exam-setup-note">${icon('info', 'xs')} La simulazione mescola domande a scelta multipla e aperte. Le aperte non hanno voto automatico: dopo la consegna trovi il passaggio della lezione da cui nascono.</p>
    </section>` : `<div class="study-tab-empty"><h2>Nessuna sbobina per ora</h2><p>Carica una lezione con del testo per generare una simulazione. <a href="#/new">Apri Nuova sbobina</a>.</p></div>`}
    <div id="examArea"></div>
  </div>`;
}

function wireExamForm(exam) {
  const form = $('#examForm');
  if (!form) return;
  const questions = exam.questions || [];
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    let correct = 0, closedTotal = 0, answered = 0, openTotal = 0;
    for (const fs of $$('.exam-q', form)) {
      const idx = Number(fs.dataset.examIndex), q = questions[idx] || {};
      if (q.type === 'multiple') {
        closedTotal++;
        const pick = $('input[type="radio"]:checked', fs);
        if (pick) answered++;
        if (pick && Number(pick.value) === Number(q.correct_index)) { correct++; fs.classList.add('is-correct'); }
        else if (pick) fs.classList.add('is-wrong');
        else fs.classList.add('is-empty');
        for (const label of $$('.exam-option', fs)) {
          const inp = $('input', label);
          if (inp && Number(inp.value) === Number(q.correct_index)) label.classList.add('is-correct');
          else if (inp && inp.checked) label.classList.add('is-wrong');
          if (inp) inp.disabled = true;
        }
        const ans = $('.exam-answer', fs); if (ans) ans.hidden = false;
      } else {
        openTotal++;
        const ref = $('.exam-reference', fs); if (ref) { ref.hidden = false; ref.open = true; }
        const ta = $('textarea', fs); if (ta) ta.disabled = true;
      }
    }
    const result = $('#examResult');
    if (result) {
      result.hidden = false;
      const pct = closedTotal ? Math.round(correct / closedTotal * 100) : 0;
      result.innerHTML = `<h2>Risultato</h2>
        <p class="exam-score"><b>${correct} / ${closedTotal}</b> risposte esatte a scelta multipla${closedTotal ? ' · ' + pct + '%' : ''}${closedTotal - answered > 0 ? ' · ' + (closedTotal - answered) + ' non risposte' : ''}</p>
        <p>${openTotal ? `Hai ${openTotal} ${openTotal === 1 ? 'domanda aperta' : 'domande aperte'}: confronta le tue risposte con i passaggi di riferimento qui sotto.` : 'Non ci sono domande aperte in questa simulazione.'}</p>
        <p class="exam-result-note">Le domande a scelta multipla sono corrette automaticamente. Per le aperte la valutazione è tua.</p>`;
    }
    const submit = $('button[type="submit"]', form); if (submit) submit.disabled = true;
    if (result) result.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  const reset = $('#btnExamReset');
  if (reset) reset.addEventListener('click', () => {
    const area = $('#examArea'), setup = $('#examSetup'), start = $('#btnExamStart');
    if (area) area.innerHTML = '';
    if (setup) { setup.hidden = false; setup.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    if (start) { start.disabled = false; start.innerHTML = `${icon('star', 'sm')} Genera simulazione`; }
  });
}

function renderExamQuestions(exam) {
  const area = $('#examArea'); if (!area) return;
  const setup = $('#examSetup'); if (setup) setup.hidden = true;
  const c = exam.counts || {};
  area.innerHTML = `<section class="exam-brief"><h2>${esc(exam.title || 'Simulazione d’esame')}</h2>
      <p>${c.multiple || 0} a scelta multipla · ${c.open || 0} aperte${exam.actual < exam.requested ? ` · trovate ${exam.actual} domande su ${exam.requested} richieste` : ''}</p>
      <p class="exam-brief-note">${esc(exam.note || '')}</p></section>
    <form id="examForm" class="exam-form">${(exam.questions || []).map((q, i) => examQuestionHTML(q, i)).join('')}
      <div class="exam-actions"><button class="btn btn-primary" id="btnExamSubmit" type="submit">${icon('check', 'sm')} Consegna</button><button class="btn btn-ghost" id="btnExamReset" type="button">Nuova simulazione</button></div>
    </form>
    <div class="exam-result" id="examResult" hidden aria-live="polite"></div>`;
  wireExamForm(exam);
  const form = $('#examForm'); if (form) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function wireExamView() {
  const btn = $('#btnExamStart'); if (!btn) return;
  btn.addEventListener('click', async () => {
    const scope = $('#examScope'), countEl = $('#examCount');
    btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = `${icon('loader', 'spin')} Preparo la simulazione…`;
    try {
      const res = await apiJSON('/exam/generate', 'POST', { session_id: (scope && scope.value) || null, count: Number(countEl && countEl.value) || 5 });
      renderExamQuestions(res.exam || {});
    } catch (err) {
      toast(err.message || 'Non sono riuscito a generare la simulazione', 'error');
      btn.disabled = false; btn.innerHTML = old;
    }
  });
}

async function renderExamView(seq) {
  view.innerHTML = loadingSkeleton();
  try { await refreshSessions(); } catch (e) { /* uso state.sessions se presente */ }
  if (seq !== routeSeq) return;
  view.innerHTML = examSetupHTML();
  wireExamView();
  document.title = 'Esame simulato · Sbobina';
}

/* --------------------------------------------------------------------------
   VISTA SESSIONE — sbobina sincronizzata con l'audio
   -------------------------------------------------------------------------- */
const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

const EXPORT_OPTIONS = [
  { fmt: 'txt', title: 'Testo semplice', desc: 'La sbobina con i riferimenti di tempo', ext: 'TXT', ic: 'text' },
  { fmt: 'srt', title: 'Sottotitoli SRT', desc: 'Per video e player compatibili', ext: 'SRT', ic: 'captions' },
  { fmt: 'vtt', title: 'Sottotitoli WebVTT', desc: 'Per il web e i tuoi player', ext: 'VTT', ic: 'captions' },
  { fmt: 'md', title: 'Markdown', desc: 'Per appunti, Notion o Obsidian', ext: 'MD', ic: 'hash' },
  { fmt: 'json', title: 'JSON', desc: 'Testo, tempi e parole per chi sviluppa', ext: 'JSON', ic: 'braces' },
  { fmt: 'outline', title: 'Schema di studio', desc: 'Punti chiave e scaletta in Markdown, pronta da stampare', ext: 'MD', ic: 'star' },
  { fmt: 'context', title: 'Contesto per AI', desc: 'Trascrizione, documento e PDF per un assistente', ext: 'MD', ic: 'sparkle' },
  { fmt: 'html', title: 'Sbobina completa (HTML)', desc: 'Schema a frecce + punti chiave + trascrizione in un solo file', ext: 'HTML', ic: 'fileText' },
  { fmt: 'svg', title: 'Schema a frecce (SVG)', desc: 'La mappa visiva da sola, vettoriale e ingrandibile', ext: 'SVG', ic: 'star' },
];

function wordsHTML(words, segIndex, fallback) {
  let out = '';
  let hasWords = false;
  for (let j = 0; j < words.length; j++) {
    const raw = String(words[j].text ?? '');
    const m = raw.match(/^(\s*)([\s\S]*)$/);
    if (m[1]) out += esc(m[1]);
    if (m[2]) {
      hasWords = true;
      out += `<span class="w" data-s="${segIndex}" data-w="${j}">${esc(m[2])}</span>`;
    }
  }
  return hasWords ? out : esc(fallback || '');
}

function speakerLabelFor(session, speaker) {
  if (speaker === null || speaker === undefined || speaker === '') return '';
  const names = (session && session.speaker_names) || {};
  const key = String(speaker);
  return names[key] || ('Interlocutore ' + (Number(speaker) + 1));
}

function segHTML(seg, i, session) {
  const words = Array.isArray(seg.words) ? seg.words : [];
  const inner = words.length ? wordsHTML(words, i, seg.text) : esc(seg.text || '');
  const hasSpeaker = seg.speaker !== null && seg.speaker !== undefined;
  const sp = hasSpeaker ? Number(seg.speaker) : -1;
  const customColor = hasSpeaker && session && session.speaker_colors ? validHexColor(session.speaker_colors[String(sp)]) : '';
  const chipStyle = customColor ? ` style="background:${customColor};border-color:${customColor};color:${speakerInkColor(customColor)}"` : '';
  const speakerChip = hasSpeaker ? `<span class="speaker-chip spk-${((sp % 6) + 6) % 6}"${chipStyle} contenteditable="false">${esc(speakerLabelFor(session, sp))}</span>` : '';
  const openPoint = (Array.isArray(session && session.unclear_points) ? session.unclear_points : [])
    .find((p) => Number(p.seg) === i && !p.resolved);
  const questionButton = `<button class="seg-question${openPoint ? ' is-marked' : ''}" type="button" data-unclear-seg="${i}" aria-pressed="${openPoint ? 'true' : 'false'}" title="${openPoint ? 'Rimuovi il segno «?» da questa frase' : 'Segna questa frase come punto poco chiaro'}" aria-label="${openPoint ? 'Rimuovi il segno punto poco chiaro dalla frase ' + (i + 1) : 'Segna la frase ' + (i + 1) + ' come punto poco chiaro'}">?</button>`;
  return `<article class="seg" data-i="${i}" id="seg-${i}"${hasSpeaker ? ` data-speaker="${sp}"` : ''}>
    <button class="seg-time" type="button" data-time="${Number(seg.start) || 0}" aria-label="Riproduci da ${fmtDuration(seg.start)}">${fmtDuration(seg.start)}</button>
    <p class="seg-text">${speakerChip}${inner}</p>
    ${questionButton}
  </article>`;
}

function transcriptHTML(session) {
  const segs = session.segments || [];
  if (!segs.length) {
    return `<div class="transcript-empty">In questa registrazione non è stato riconosciuto parlato. Prova con un modello più grande nelle Impostazioni.</div>`;
  }
  return `<div class="transcript" id="transcript" aria-label="Trascrizione sincronizzata">${segs.map((seg, i) => segHTML(seg, i, session)).join('')}</div>`;
}

function sessionTabsHTML(session, active) {
  const base = '#/session/' + encodeURIComponent(session.id);
  const pdfN = session.pdf && session.pdf.pages ? `<span class="stab-count">${session.pdf.pages}</span>` : '';
  return `<nav class="session-tabs" aria-label="Sezioni della sbobina">
    <a class="stab ${active === 'transcript' ? 'is-active' : ''}" href="${base}">${icon('wave', 'sm')}<span>Trascrizione</span></a>
    <a class="stab ${active === 'studio' ? 'is-active' : ''}" href="${base}/studio">${icon('text', 'sm')}<span>Studio</span></a>
    <a class="stab ${active === 'doc' ? 'is-active' : ''}" href="${base}/documento">${icon('pencil', 'sm')}<span>Documento</span></a>
    <a class="stab ${active === 'pdf' ? 'is-active' : ''}" href="${base}/pdf">${icon('fileText', 'sm')}<span>PDF</span>${pdfN}</a>
    <a class="stab ${active === 'schema' ? 'is-active' : ''}" href="${base}/schema">${icon('star', 'sm')}<span>Schema</span></a>
    ${(session.has_comparison || (session.pdf && session.pdf.pages)) ? `<a class="stab ${active === 'confronto' ? 'is-active' : ''}" href="${base}/confronto">${icon('sparkle', 'sm')}<span>Confronto</span></a>` : ''}
  </nav>`;
}

function sessionOrgHTML(s) {
  const subject = (s.subject || '').trim();
  const tags = Array.isArray(s.tags) ? s.tags : [];
  const status = sessionListenStatus(s);
  const groups = sessionGroups(s);
  return `<div class="session-org" id="sessionOrg">
    <span class="org-label">${icon('folder', 'xs')} Materia</span>
    ${subject ? `<span class="org-subject">${esc(subject)}</span>` : '<span class="org-none">Non assegnata</span>'}
    <span class="org-sep" aria-hidden="true"></span>
    <span class="org-label">${icon('tag', 'xs')} Tag</span>
    ${tags.length ? tags.map((t) => `<span class="org-tag">#${esc(t)}</span>`).join('') : '<span class="org-none">nessun tag</span>'}
    <span class="org-sep" aria-hidden="true"></span>
    <span class="org-label">Stato</span>
    <span class="org-status ${status}">${status === 'listened' ? icon('check', 'xs') + ' Ascoltato' : 'Da ascoltare'}</span>
    <span class="org-sep" aria-hidden="true"></span>
    <span class="org-label">${icon('folder', 'xs')} Gruppi</span>
    ${groups.length ? groups.map((g) => `<span class="org-group" style="--group-color:${validHexColor(g.color) || '#c49a25'}">${icon('folder', 'xs')} ${esc(g.name)}</span>`).join('') : '<span class="org-none">nessun gruppo</span>'}
    <button class="org-edit" id="btnEditOrg" type="button" title="Cambia materia e tag">${icon('pencil', 'xs')} Modifica</button>
  </div>`;
}

function keypointsHTML(kps) {
  const list = Array.isArray(kps) ? kps : [];
  if (!list.length) return '';
  return `<section class="keypoints" id="keypoints" aria-label="Punti chiave">
    <div class="kp-head">
      <div class="kp-heading"><span class="kp-ico">${icon('star', 'sm')}</span><h2>Punti chiave</h2><span class="kp-count">${list.length}</span></div>
      <p class="kp-sub">Le frasi che è importante ricordare, riconosciute da parole spia come «ricorda», «importante» o «esame». Clicca per riascoltarle.</p>
    </div>
    <div class="kp-list">
      ${list.map((k) => `<button type="button" class="kp-item" data-start="${Number(k.start) || 0}" aria-label="Riproduci da ${fmtDuration(k.start)}: ${esc(k.text)}">
        <span class="kp-time">${fmtDuration(k.start)}</span>
        <span class="kp-text">${esc(k.text)}</span>
        <span class="kp-why">${(k.reasons || []).slice(0, 3).map((r) => `<span class="kp-chip">${esc(r)}</span>`).join('')}</span>
        <span class="kp-play">${icon('play', 'sm')}</span>
      </button>`).join('')}
    </div>
  </section>`;
}

function unclearSectionHTML(session) {
  const pts = Array.isArray(session.unclear_points) ? session.unclear_points : [];
  if (!pts.length) return '';
  const open = pts.filter((p) => !p.resolved).length;
  return `<section class="unclear" id="unclear" aria-label="Punti da chiarire">
    <div class="unclear-head"><div><h2>Punti da chiarire</h2><span class="unclear-count">${open} ${open === 1 ? 'aperto' : 'aperti'}</span></div>
      <button class="btn btn-soft btn-sm" id="btnCopyUnclear" type="button">${icon('copy', 'sm')} Copia domande</button></div>
    <p class="unclear-sub">Hai toccato «?» su una frase: scrivi qui la tua domanda e portala al ricevimento o incollala in una email. Tocca di nuovo «?» per togliere il segno.</p>
    <ol class="unclear-list">${pts.map((p) => `<li class="unclear-item${p.resolved ? ' is-resolved' : ''}" data-uid="${esc(p.id)}">
      <button class="unclear-time" type="button" data-unclear-jump="${Number(p.start) || 0}" title="Riascolta da qui">${fmtDuration(p.start)}</button>
      <div class="unclear-body"><blockquote class="unclear-quote">${esc(p.text || '')}</blockquote>
        <input class="unclear-note-input" type="text" maxlength="2000" data-unclear-note="${esc(p.id)}" value="${esc(p.note || '')}" placeholder="Scrivi la tua domanda… (la salvo appena esci dal campo)" aria-label="Domanda o nota per questo punto">
        <div class="unclear-row"><button class="unclear-action" type="button" data-unclear-resolve="${esc(p.id)}">${p.resolved ? 'Riapri' : 'Segna come chiarito'}</button>
          <button class="unclear-action danger" type="button" data-unclear-delete="${esc(p.id)}">Elimina</button></div>
      </div></li>`).join('')}</ol>
  </section>`;
}

function unclearQuestionsText(session) {
  const pts = (session.unclear_points || []).filter((p) => !p.resolved);
  if (!pts.length) return '';
  return 'Domande da portare al ricevimento — ' + (session.title || 'Sbobina') + '\n\n' +
    pts.map((p, i) => `${i + 1}. [${fmtDuration(p.start)}] ${p.text || ''}${p.note ? '\n   Nota: ' + p.note : ''}`).join('\n\n') + '\n';
}

function suggestionsHTML(items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return '';
  const hasCurated = list.some((x) => x.source === 'curated');
  return `<section class="suggestions" id="suggestions" aria-label="Domande suggerite">
    <div class="suggestions-head"><h2>Domande suggerite</h2><span class="sugg-tag">${hasCurated ? 'domande curate + spunti locali' : 'spunti locali · euristici'}</span></div>
    <p class="suggestions-sub">${hasCurated ? 'Domande preparate per questa lezione, collegate al passaggio da cui nascono; sotto trovi anche gli spunti locali. «Aggiungi a ?» le salva tra i punti da chiarire.' : 'Poche domande legate a un punto preciso della lezione. Scegli tu se farle: «Aggiungi a ?» le salva tra i punti da chiarire.'}</p>
    <ul class="suggestion-list">${list.map((x) => `<li class="suggestion" data-id="${esc(x.id)}">
      <button type="button" class="suggestion-time" data-suggestion-jump="${Number(x.start) || 0}" title="Riascolta da qui">${fmtDuration(x.start || 0)}</button>
      <div class="suggestion-body"><div class="suggestion-kind">${esc(x.kind_label || 'Spunto')}</div>
        <p class="suggestion-text">${esc(x.text || '')}</p>
        <p class="suggestion-quote">«${esc(x.quote || '')}»</p></div>
      ${(x.seg !== null && x.seg !== undefined) ? `<button type="button" class="btn btn-soft btn-sm suggestion-save" data-suggestion-save="${Number(x.seg)}" data-suggestion-text="${esc(x.text || '')}">${icon('plus', 'sm')} Aggiungi a «?»</button>` : ''}
    </li>`).join('')}</ul>
  </section>`;
}

function exercisesHTML(items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return '';
  return `<section class="exercises" id="exercises" aria-label="Esercizi">
    <div class="exercises-head"><h2>Esercizi</h2><span class="ex-tag">dal contenuto della lezione</span></div>
    <p class="exercises-sub">Scegli una risposta e controlla subito. Sono generati localmente dal testo: possono essere imprecisi, verifica sulla trascrizione.</p>
    <ol class="exercise-list">${list.map((x, i) => `<li class="exercise" data-ex-id="${esc(x.id)}"${x.kind === 'cloze' ? ` data-ex-correct="${Number(x.correct_index)}" data-ex-explanation="${esc(x.explanation || '')}"` : ''}>
      <span class="exercise-num">${i + 1}</span>
      <div class="exercise-main">
        <p class="exercise-prompt">${esc(x.prompt || '')}</p>
        ${x.kind === 'cloze' ? `<div class="exercise-options">${(x.options || []).map((o, j) => `<button class="exercise-option" type="button" data-ex-option="${j}">${esc(o)}</button>`).join('')}</div><p class="exercise-feedback" hidden></p>` : `<details class="exercise-open"><summary>Mostra una risposta di riferimento</summary><p>${esc(x.sample || x.explanation || '')}</p></details>`}
        <p class="exercise-meta">${icon('clock', 'xs')} ${fmtDuration(x.start || 0)} · dalla trascrizione</p>
      </div>
    </li>`).join('')}</ol>
  </section>`;
}

function recallHTML(session) {
  const ex = session.self_explanation && typeof session.self_explanation === 'object' ? session.self_explanation : null;
  const text = ex ? String(ex.text || '') : '';
  const wc = ex ? Number(ex.word_count) || text.split(/\s+/).filter(Boolean).length : 0;
  return `<section class="recall" id="recall" aria-label="Auto-spiegazione">
    <div class="recall-head"><div class="eyebrow no-rule">Auto-spiegazione</div><span class="recall-tag">prima dei Punti chiave</span></div>
    <p class="recall-prompt">Senza rileggere, <b>spiega in tre parole</b> quello che hai capito di questa lezione. Poi confronta con i Punti chiave.</p>
    <textarea class="recall-text" id="recallText" maxlength="2000" rows="2" placeholder="Tre parole o una frase…" aria-label="Spiega in tre parole cosa hai capito">${esc(text)}</textarea>
    <div class="recall-foot"><span class="recall-count" id="recallCount">${wc} ${wc === 1 ? 'parola' : 'parole'}</span>
      <button class="btn btn-primary btn-sm" id="btnRecallSave" type="button">${ex ? 'Aggiorna e confronta' : 'Salva e confronta con i Punti chiave'}</button>
      ${ex ? '<button class="btn btn-ghost btn-sm" id="btnRecallDelete" type="button">Cancella</button>' : ''}
      <span class="recall-msg" id="recallMsg"></span></div>
  </section>`;
}

function sessionBaseHTML(s, active = 'transcript') {
  const src = s.source || {};
  const kindHtml = src.kind === 'live'
    ? `${icon('mic', 'xs')} Registrazione dal vivo`
    : src.kind === 'shared'
      ? `${icon('share', 'xs')} Sbobina condivisa`
    : `${icon('fileAudio', 'xs')} Da file${src.ext ? ' · ' + esc(String(src.ext).toUpperCase()) : ''}`;
  const followOn = state.settings.auto_scroll !== false;
  const ae = s.audio_enhance;
  const aeLabel = ae && ae.mode && ae.mode !== 'off' ? (AUDIO_ENHANCE_LABELS[ae.mode] || ae.mode) : '';
  const aeTitle = aeLabel && ae ? `Rumore: ${ae.before ? ae.before.noise_floor_db : '—'} → ${ae.after ? ae.after.noise_floor_db : '—'} dBFS · parlato ${ae.after ? ae.after.speech_rms_db : '—'} dBFS · guadagno ${ae.gain_db || 0} dB` : '';
  const sessionColor = validHexColor(s.color);
  return `<div class="session-view" id="sessionView">
    <div class="session-topline">
      <a class="back-link" href="#/library">${icon('arrowLeft')} Libreria</a>
      <span class="session-kind">${kindHtml}</span>
    </div>
    ${sessionTabsHTML(s, active)}
    <div class="session-title-row">
      <h1 class="session-title display" id="sessionTitle">${sessionColor ? `<span class="session-color-dot" style="background:${sessionColor}" aria-hidden="true"></span>` : ''}${esc(s.title)}</h1>
      <button class="icon-btn title-edit" id="btnEditTitle" type="button" aria-label="Rinomina questa sbobina" title="Rinomina">${icon('pencil')}</button>
    </div>
    <div class="session-meta">
      <span class="meta-item">${icon('calendar')} ${esc(fmtDateShort(s.created_at))}</span>
      <span class="meta-item">${icon('clock')} ${fmtDuration(s.duration)}</span>
      <span class="meta-item">${icon('globe')} ${esc(langName(s.language))}</span>
      <span class="meta-item">${icon('cpu')} ${esc(modelLabel(s.model))}</span>
      ${aeLabel ? `<span class="meta-item meta-audio" title="${esc(aeTitle)}">${icon('sparkle')} Audio migliorato · ${esc(aeLabel)}</span>` : ''}
      ${src.name ? `<span class="meta-item meta-file" title="${esc(src.name)}">${icon('fileAudio')} ${esc(src.name)}</span>` : ''}
    </div>
    ${sessionOrgHTML(s)}
    <div class="session-actions">
      <button class="btn btn-soft" id="btnCopy" type="button">${icon('copy', 'sm')} Copia testo</button>
      <div class="menu-wrap">
        <button class="btn btn-primary" id="btnExport" type="button" aria-haspopup="menu" aria-expanded="false">${icon('download', 'sm')} Esporta ${icon('chevronDown', 'sm')}</button>
        <div class="menu" id="exportMenu" role="menu" hidden>
          ${EXPORT_OPTIONS.map((o) => `<button class="menu-item" type="button" role="menuitem" data-export="${o.fmt}">
            <span class="menu-ic">${icon(o.ic)}</span>
            <span><span class="menu-name">${esc(o.title)}</span><span class="menu-desc">${esc(o.desc)}</span></span>
            <span class="menu-tail">${o.ext}</span>
          </button>`).join('')}
        </div>
      </div>
      <a class="btn btn-soft" id="btnDownloadAudio" href="/api/sessions/${encodeURIComponent(s.id)}/audio/download" download title="Scarica il file WAV dell'audio${aeLabel ? ' migliorato' : ''}">${icon('download', 'sm')} ${aeLabel ? 'Scarica audio migliorato' : 'Scarica audio'}</a>
      <a class="btn btn-soft" id="btnSharePack" href="/api/sessions/${encodeURIComponent(s.id)}/share" download title="Scarica un pacchetto .zip con audio, trascrizione, note e domande, importabile in un’altra Sbobina">${icon('share', 'sm')} Condividi pacchetto</a>
    </div>

    <div class="player" id="player" aria-label="Riproduttore audio">
      <div class="player-main">
        <button class="play-btn" id="btnPlay" type="button" aria-label="Riproduci">${icon('play', 'play-offset')}</button>
        <div class="player-time"><span id="curTime">00:00</span><span class="time-sep">/</span><span id="durTime">${fmtDuration(s.duration)}</span></div>
        <div class="wave-wrap">
          <canvas id="waveCanvas" aria-label="Forma d'onda dell'audio. Clicca o trascina per spostarti."></canvas>
          <div class="wave-tip" id="waveTip" hidden>00:00</div>
        </div>
        <button class="icon-btn jump-btn" id="btnBack5" type="button" title="Indietro di 5 secondi" aria-label="Indietro di 5 secondi">${icon('rotateCcw')}<span class="jump-num">5</span></button>
        <button class="icon-btn jump-btn" id="btnFwd5" type="button" title="Avanti di 5 secondi" aria-label="Avanti di 5 secondi">${icon('rotateCw')}<span class="jump-num">5</span></button>
        <button class="speed-btn" id="btnSpeed" type="button" title="Velocità di riproduzione" aria-label="Velocità di riproduzione">${speedLabel(state.settings.playback_rate || 1)}</button>
      </div>
      <div class="player-sub">
        <span class="player-hint"><kbd>Spazio</kbd> play / pausa <span class="sep">·</span> <kbd>←</kbd> <kbd>→</kbd> 5 s <span class="sep">·</span> clicca una parola per riascoltarla</span>
        <button class="follow-toggle ${followOn ? 'is-on' : ''}" id="btnFollow" type="button" aria-pressed="${followOn ? 'true' : 'false'}" title="Scorri la sbobina seguendo l'audio"><span class="dot-ind"></span> Segui la lettura</button>
      </div>
    </div>

`;
}

function sessionHTML(s, keypoints = []) {
  const src = s.source || {};
  const segs = s.segments || [];
  const wc = s.word_count || 0;
  const kindHtml = src.kind === 'live'
    ? `${icon('mic', 'xs')} Registrazione dal vivo`
    : `${icon('fileAudio', 'xs')} Da file${src.ext ? ' · ' + esc(String(src.ext).toUpperCase()) : ''}`;
  const followOn = state.settings.auto_scroll !== false;
  const ae = s.audio_enhance;
  const aeLabel = ae && ae.mode && ae.mode !== 'off' ? (AUDIO_ENHANCE_LABELS[ae.mode] || ae.mode) : '';
  const aeTitle = aeLabel && ae ? `Rumore: ${ae.before ? ae.before.noise_floor_db : '—'} → ${ae.after ? ae.after.noise_floor_db : '—'} dBFS · parlato ${ae.after ? ae.after.speech_rms_db : '—'} dBFS · guadagno ${ae.gain_db || 0} dB` : '';
  const diar = s.diarization || {};
  const sessionColor = validHexColor(s.color);
  const diarized = !!diar.done;
  const diarState = (s.diarization_state && s.diarization_state.state) || (diarized ? 'done' : 'available');
  const speakerIds = diarized
    ? Array.from(new Set(segs.map((x) => x.speaker).filter((x) => x !== null && x !== undefined).map(Number))).sort((a, b) => a - b)
    : [];
  const speakerCounts = {};
  if (diarized) segs.forEach((x) => { if (x.speaker !== null && x.speaker !== undefined) speakerCounts[x.speaker] = (speakerCounts[x.speaker] || 0) + 1; });
  return `${sessionBaseHTML(s, 'transcript')}

    <div class="transcript-toolbar">
      <div class="tt-left"><span class="eyebrow no-rule">Trascrizione</span><span class="tt-count" id="ttCount">${segsesCount(segs, wc)}</span></div>
      <button class="btn btn-soft btn-sm tt-edit" id="btnEditTranscript" type="button" title="Correggi le parole sbagliate: la modifica viene salvata con i tempi">${icon('pencil', 'sm')} Modifica trascrizione</button>
      ${diarized ? `<span class="tt-diarized" title="Interlocutori riconosciuti automaticamente">${icon('users', 'sm')} ${diar.speaker_count || speakerIds.length} ${(diar.speaker_count || speakerIds.length) === 1 ? 'interlocutore' : 'interlocutori'}</span>` : `<button class="btn btn-soft btn-sm tt-diarize" id="btnDiarize" type="button" ${diarState === 'unavailable' ? 'disabled' : ''} ${diarState === 'running' ? 'disabled' : ''} title="Riconosce chi parla e assegna ogni frase a un interlocutore (una volta per sbobina, qualche minuto)">${icon('users', 'sm')} <span id="btnDiarizeLabel">${diarState === 'running' ? 'Riconosco chi parla…' : 'Riconosci chi parla'}</span></button>`}
      ${diarized && speakerIds.length ? `<button class="tt-speakers-edit" id="btnEditSpeakers" type="button" title="Rinomina gli interlocutori e cambia i loro colori">${icon('pencil', 'xs')} Nomi e colori</button>` : ''}
      ${diarized && speakerIds.length > 1 ? `<select class="tt-speaker-filter" id="speakerFilter" aria-label="Filtra per interlocutore" title="Mostra solo le frasi di un interlocutore"><option value="all">Tutti (${segs.length})</option>${speakerIds.map((id) => `<option value="${id}">${esc(speakerLabelFor(s, id))} (${speakerCounts[id] || 0})</option>`).join('')}</select>` : ''}
      <div class="tt-search">${icon('search')}
        <input id="searchInput" type="text" placeholder="Cerca nella sbobina…" aria-label="Cerca nella sbobina">
        <span class="search-count" id="searchCount"></span>
        <span id="searchNav" hidden>
          <button class="search-nav" id="searchPrev" type="button" aria-label="Risultato precedente">${icon('chevronLeft')}</button>
          <button class="search-nav" id="searchNext" type="button" aria-label="Risultato successivo">${icon('chevronRight')}</button>
        </span>
      </div>
    </div>
    <div class="transcript-edit-bar" id="transcriptEditBar" hidden>
      <span class="teb-msg">${icon('pencil', 'sm')} Clicca una frase e correggi il testo. Al salvataggio i tempi delle parole della frase vengono ridistribuiti.</span>
      <button class="btn btn-primary btn-sm" id="btnSaveTranscript" type="button">${icon('check', 'sm')} Salva trascrizione</button>
      <button class="btn btn-ghost btn-sm" id="btnCancelTranscript" type="button">Annulla</button>
      <span class="teb-state" id="transcriptEditState"></span>
    </div>
    ${transcriptHTML(s)}
  </div>`;
}

function sessionStudyTabsHTML(session, active = 'ripasso', counts = {}) {
  const base = '#/session/' + encodeURIComponent(session.id) + '/studio';
  const href = (key) => key === 'ripasso' ? base : base + '/' + key;
  const tab = (key, label, n) => `<a class="study-tab${active === key ? ' is-active' : ''}" href="${href(key)}"${active === key ? ' aria-current="page"' : ''}>${esc(label)}${n ? `<span class="stab-count">${Number(n)}</span>` : ''}</a>`;
  return `<nav class="study-tabs" aria-label="Strumenti di studio">
    ${tab('ripasso', 'Ripasso', counts.ripasso)}
    ${tab('domande', 'Domande', counts.domande)}
    ${tab('esercizi', 'Esercizi', counts.esercizi)}
    <button class="btn btn-soft btn-sm study-prepare" id="btnPrepareAll" type="button" title="Prepara tag suggeriti, confronto se c’è un PDF, Punti chiave, domande ed esercizi: tutto in locale, senza modello AI">${icon('sparkle', 'sm')} Prepara tutto</button>
  </nav>`;
}

function studyEmptyHTML(title, text) {
  return `<div class="study-tab-empty"><h2>${esc(title)}</h2><p>${esc(text)}</p></div>`;
}

function sessionStudyHTML(s, keypoints = [], suggestedQuestions = [], exerciseList = [], active = 'ripasso') {
  if (!['ripasso', 'domande', 'esercizi'].includes(active)) active = 'ripasso';
  const openUnclear = (s.unclear_points || []).filter((p) => !p.resolved).length;
  const counts = { ripasso: keypoints.length, domande: openUnclear + suggestedQuestions.length, esercizi: exerciseList.length };
  let content = '';
  if (active === 'domande') content = unclearSectionHTML(s) + suggestionsHTML(suggestedQuestions);
  else if (active === 'esercizi') content = exercisesHTML(exerciseList);
  else content = recallHTML(s) + keypointsHTML(keypoints);
  if (!content) {
    if (active === 'domande') content = studyEmptyHTML('Nessuna domanda per ora', 'Marca una frase con «?» nella Trascrizione oppure torna più tardi: qui compariranno i punti da chiarire e le domande suggerite.');
    else if (active === 'esercizi') content = studyEmptyHTML('Nessun esercizio per ora', 'Questa sbobina non ha ancora esercizi generabili. Torna alla Trascrizione e controlla che il testo sia sufficiente.');
    else content = studyEmptyHTML('Nessun punto chiave per ora', 'La lezione non contiene abbastanza frasi spia. Puoi comunque scrivere la tua Auto-spiegazione qui sopra.');
  }
  return `${sessionBaseHTML(s, 'studio')}
    ${sessionStudyTabsHTML(s, active, counts)}
    <p class="study-ai-note">${icon('info', 'xs')} «Prepara tutto» lavora in locale, senza un modello AI. Per un’analisi generativa: <strong>Esporta → Contesto per AI</strong>, poi usalo nel tuo assistente.</p>
    <div class="study-tab-panel" id="studyTabPanel">${content}</div>
  </div>`;
}

function segsesCount(segs, wc) { return `${plural(segs.length, 'frase', 'frasi')} · ${plural(wc, 'parola', 'parole')}`; }

async function renderSessionView(seq, sid) {
  view.innerHTML = loadingSkeleton();
  let session;
  try {
    session = await api('/sessions/' + encodeURIComponent(sid));
  } catch (err) {
    if (seq === routeSeq) renderSessionMissing(err.message);
    return;
  }
  if (seq !== routeSeq) return;
  let keypoints = [];
  try {
    const kp = await api('/sessions/' + encodeURIComponent(sid) + '/keypoints');
    keypoints = kp.keypoints || [];
  } catch (e) { keypoints = []; }
  if (seq !== routeSeq) return;
  document.title = (session.title || 'Sbobina') + ' · Sbobina';
  view.innerHTML = sessionHTML(session, keypoints);
  initSessionView(session, keypoints);
}

async function renderSessionStudyView(seq, sid, active) {
  active = ['ripasso', 'domande', 'esercizi'].includes(active) ? active : 'ripasso';
  view.innerHTML = loadingSkeleton();
  let session;
  try {
    session = await api('/sessions/' + encodeURIComponent(sid));
  } catch (err) {
    if (seq === routeSeq) renderSessionMissing(err.message);
    return;
  }
  if (seq !== routeSeq) return;
  let keypoints = [];
  try {
    const kp = await api('/sessions/' + encodeURIComponent(sid) + '/keypoints');
    keypoints = kp.keypoints || [];
  } catch (e) { keypoints = []; }
  let suggestedQuestions = [];
  try {
    const sg = await api('/sessions/' + encodeURIComponent(sid) + '/suggestions');
    suggestedQuestions = sg.suggestions || [];
  } catch (e) { suggestedQuestions = []; }
  let exerciseList = [];
  try {
    const ex = await api('/sessions/' + encodeURIComponent(sid) + '/exercises');
    exerciseList = ex.exercises || [];
  } catch (e) { exerciseList = []; }
  if (seq !== routeSeq) return;
  document.title = (session.title || 'Sbobina') + ' · Studio · Sbobina';
  view.innerHTML = sessionStudyHTML(session, keypoints, suggestedQuestions, exerciseList, active);
  initSessionView(session, keypoints);
}

function renderSessionMissing(message) {
  view.innerHTML = `<div class="session-missing">
    <div class="eyebrow" style="justify-content:center">Sbobina</div>
    <h2>Questa sbobina non c'è (più).</h2>
    <p>${esc(message || 'Potrebbe essere stata eliminata dalla libreria.')}</p>
    <a class="btn btn-primary" href="#/library">Torna alla libreria</a>
  </div>`;
  document.title = 'Sbobina non trovata · Sbobina';
}

function showMenuItemsForExport(session, fmt) { return doExport(session, fmt); }

async function doExport(session, fmt) {
  const bridge = window.pywebview && window.pywebview.api;
  if (bridge && typeof bridge.save_export === 'function') {
    try {
      const res = await bridge.save_export(session.id, fmt);
      if (res && res.ok) toast('Esportazione salvata: ' + res.path, 'success', { timeout: 6000 });
      else if (res && !res.cancelled) toast((res && res.error) || 'Esportazione non riuscita.', 'error');
    } catch (e) { toast('Esportazione non riuscita: ' + (e.message || e), 'error'); }
    return;
  }
  const a = document.createElement('a');
  const isAiFormat = fmt === 'context' || fmt === 'outline';
  a.href = '/api/sessions/' + encodeURIComponent(session.id) +
    (isAiFormat ? '/context?format=' + (fmt === 'context' ? 'md' : 'outline') : '/export?fmt=' + encodeURIComponent(fmt));
  a.download = '';
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast(`Esportazione ${fmt.toUpperCase()} avviata`, 'success', { timeout: 2500 });
}

function startTitleEdit(session) {
  if (document.getElementById('titleEditInput')) return;
  const h1 = document.getElementById('sessionTitle');
  const btn = document.getElementById('btnEditTitle');
  if (!h1) return;
  const input = document.createElement('input');
  input.id = 'titleEditInput';
  input.className = 'title-input';
  input.value = session.title || '';
  input.maxLength = 200;
  input.setAttribute('aria-label', 'Titolo della sbobina');
  h1.replaceWith(input);
  if (btn) btn.hidden = true;
  input.focus();
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    if (save) {
      const value = input.value.trim();
      if (!value) { toast('Il titolo non può essere vuoto.', 'error'); input.focus(); return; }
      done = true;
      if (value !== session.title) {
        try {
          const r = await apiJSON('/sessions/' + encodeURIComponent(session.id), 'PATCH', { title: value });
          session.title = (r.session && r.session.title) || value;
          const sum = (state.sessions || []).find((x) => x.id === session.id);
          if (sum) sum.title = session.title;
          document.title = session.title + ' · Sbobina';
        } catch (e) { toast(e.message, 'error'); }
      }
    } else done = true;
    const h = document.createElement('h1');
    h.className = 'session-title display';
    h.id = 'sessionTitle';
    h.textContent = session.title || '';
    input.replaceWith(h);
    if (btn) btn.hidden = false;
    h.addEventListener('dblclick', () => startTitleEdit(session));
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => { finish(true); });
}

function wireSessionOrg(session) {
  const b = document.getElementById('btnEditOrg');
  if (!b) return;
  b.addEventListener('click', async () => {
    const changed = await organizationModal(session);
    if (!changed) return;
    try { await refreshSessions(); } catch (e) { /* la vista resta utilizzabile */ }
    await onRoute();
  });
}

function groupsManagerModal() {
  return new Promise((resolve) => {
    const root = document.getElementById('modalRoot');
    if (!root) { resolve(false); return; }
    const prevFocus = document.activeElement;
    let changed = false, closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      root.innerHTML = '';
      resolve(changed);
      if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* noop */ } }
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    function draw() {
      const groups = state.groups || [];
      root.innerHTML = `<div class="modal-backdrop" role="presentation">
        <div class="modal modal-groups" role="dialog" aria-modal="true" aria-labelledby="groupsModalTitle">
          <h3 id="groupsModalTitle">Gruppi della libreria</h3>
          <p>Crea gruppi con un nome e un colore per raccogliere le sbobine. Una sbobina può stare in più gruppi.</p>
          <div class="group-manager-list">
            ${groups.length ? groups.map((g) => `<div class="group-manager-row" data-gid="${esc(g.id)}">
              <input type="color" class="group-color-input" value="${validHexColor(g.color) || SESSION_PALETTE[0]}" aria-label="Colore del gruppo ${esc(g.name)}">
              <input type="text" class="input group-name-input" maxlength="60" value="${esc(g.name)}" aria-label="Nome del gruppo">
              <span class="group-manager-count">${g.count || 0} sbobine</span>
              <button class="btn btn-soft btn-sm group-save-btn" type="button">Salva</button>
              <button class="btn btn-ghost btn-sm group-del-btn" type="button">Elimina</button>
            </div>`).join('') : '<p class="modal-hint">Nessun gruppo. Creane uno qui sotto.</p>'}
          </div>
          <div class="group-new-row">
            <input type="text" class="input" id="newGroupName" maxlength="60" placeholder="Nome del nuovo gruppo, es. Anatomia" aria-label="Nome del nuovo gruppo">
            <input type="color" class="group-color-input" id="newGroupColor" value="${SESSION_PALETTE[0]}" aria-label="Colore del nuovo gruppo">
            <button class="btn btn-soft" id="btnNewGroup" type="button">${icon('plus', 'sm')} Crea gruppo</button>
          </div>
          <p class="modal-hint">Per assegnare i gruppi a una sbobina: aprila → «Modifica» accanto a Materia/Tag.</p>
          <div class="modal-actions"><button class="btn btn-primary" id="groupsClose" type="button">Chiudi</button></div>
        </div>
      </div>`;
      const nameEl = $('#newGroupName', root), colorEl = $('#newGroupColor', root);
      $$('.group-save-btn', root).forEach((btn) => btn.addEventListener('click', async () => {
        const row = btn.closest('.group-manager-row');
        if (!row) return;
        const name = $('.group-name-input', row).value.trim();
        const color = $('.group-color-input', row).value;
        btn.disabled = true;
        try {
          await apiJSON('/groups/' + encodeURIComponent(row.dataset.gid), 'PATCH', { name, color });
          await reloadGroups();
          changed = true;
          toast('Gruppo aggiornato', 'success', { timeout: 1500 });
          draw();
        } catch (e) { toast(e.message, 'error'); btn.disabled = false; }
      }));
      $$('.group-del-btn', root).forEach((btn) => btn.addEventListener('click', async () => {
        const row = btn.closest('.group-manager-row');
        if (!row) return;
        const name = $('.group-name-input', row).value.trim() || 'questo gruppo';
        if (!window.confirm(`Eliminare il gruppo «${name}»? Le sbobine resteranno nella libreria senza questo gruppo.`)) return;
        btn.disabled = true;
        try {
          await api('/groups/' + encodeURIComponent(row.dataset.gid), { method: 'DELETE' });
          await reloadGroups();
          changed = true;
          toast('Gruppo eliminato', 'success', { timeout: 1500 });
          draw();
        } catch (e) { toast(e.message, 'error'); btn.disabled = false; }
      }));
      const newBtn = $('#btnNewGroup', root);
      const createGroup = async () => {
        if (!newBtn) return;
        const name = nameEl.value.trim();
        if (!name) { toast('Scrivi un nome per il gruppo', 'error'); nameEl.focus(); return; }
        newBtn.disabled = true;
        try {
          await apiJSON('/groups', 'POST', { name, color: colorEl.value });
          await reloadGroups();
          changed = true;
          toast('Gruppo creato', 'success', { timeout: 1500 });
          draw();
        } catch (e) { toast(e.message, 'error'); newBtn.disabled = false; }
      };
      if (newBtn) newBtn.addEventListener('click', createGroup);
      if (nameEl) nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); createGroup(); } });
      $('#groupsClose', root).addEventListener('click', close);
      $('.modal-backdrop', root).addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) close(); });
    }
    document.addEventListener('keydown', onKey);
    draw();
  });
}

function organizationModal(session) {
  return new Promise((resolve) => {
    const root = document.getElementById('modalRoot');
    if (!root) { resolve(false); return; }
    const subjects = Array.from(new Set((state.sessions || []).map((s) => (s.subject || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, 'it'));
    const knownTags = Array.from(new Set((state.sessions || []).flatMap((s) => s.tags || []).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, 'it'));
    const groups = state.groups || [];
    const currentGroups = new Set(Array.isArray(session.group_ids) ? session.group_ids : []);
    let orgColor = validHexColor(session.color);
    root.innerHTML = `<div class="modal-backdrop" role="presentation">
      <div class="modal modal-org" role="dialog" aria-modal="true" aria-labelledby="orgModalTitle">
        <h3 id="orgModalTitle">Organizza sbobina</h3>
        <p>Materia, tag, colore, stato di ascolto e gruppi: ritrovi la sbobina filtrando o raggruppando la libreria.</p>
        <label class="org-field"><span>Materia</span>
          <input class="input" id="orgSubject" type="text" maxlength="80" placeholder="Es. Biologia, Diritto privato…" value="${esc(session.subject || '')}" list="orgSubjectList" autocomplete="off">
        </label>
        <datalist id="orgSubjectList">${subjects.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>
        <label class="org-field"><span>Tag <small>separati da virgola</small></span>
          <input class="input" id="orgTags" type="text" maxlength="400" placeholder="Es. fotosintesi, esame, capitolo 3" value="${esc((session.tags || []).join(', '))}" autocomplete="off">
        </label>
        ${knownTags.length ? `<div class="org-suggest"><span>Suggeriti:</span>${knownTags.slice(0, 12).map((t) => `<button type="button" class="org-suggest-tag" data-org-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}
        <div class="org-grid">
          <label class="org-field"><span>Stato di ascolto</span>
            <select class="input" id="orgStatus">
              <option value="to_listen" ${sessionListenStatus(session) === 'to_listen' ? 'selected' : ''}>Da ascoltare</option>
              <option value="listened" ${sessionListenStatus(session) === 'listened' ? 'selected' : ''}>Ascoltato</option>
            </select>
          </label>
          <div class="org-field"><span>Colore della sbobina</span>
            <div class="org-palette" id="orgPalette">
              ${SESSION_PALETTE.map((c) => `<button type="button" class="org-swatch" data-org-color="${c}" style="background:${c}" aria-label="Colore ${c}"></button>`).join('')}
              <button type="button" class="org-swatch-none" id="orgColorNone">Nessuno</button>
              <input type="color" class="org-color-custom" id="orgColorCustom" value="${orgColor || SESSION_PALETTE[0]}" aria-label="Colore personalizzato">
            </div>
          </div>
        </div>
        <fieldset class="org-groups-field">
          <legend>Gruppi</legend>
          ${groups.length ? `<div class="org-group-checks">${groups.map((g) => `<label class="org-group-check"><input type="checkbox" class="org-group-checkbox" value="${esc(g.id)}" ${currentGroups.has(g.id) ? 'checked' : ''}><span class="org-group-dot" style="background:${validHexColor(g.color) || '#c49a25'}"></span><span>${esc(g.name)}</span></label>`).join('')}</div>` : '<p class="modal-hint">Nessun gruppo: crealo dalla Libreria con «Gestisci gruppi».</p>'}
        </fieldset>
        <p class="modal-hint">Lascia vuoto un campo per rimuoverlo. Massimo 12 tag. I gruppi si creano dalla Libreria → «Gestisci gruppi».</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" id="orgCancel" type="button">Annulla</button>
          <button class="btn btn-primary" id="orgSave" type="button">Salva</button>
        </div>
      </div>
    </div>`;
    const subjInput = $('#orgSubject', root), tagsInput = $('#orgTags', root), statusInput = $('#orgStatus', root);
    const swatches = $$('[data-org-color]', root), noneBtn = $('#orgColorNone', root), customColor = $('#orgColorCustom', root);
    const syncColor = () => {
      for (const b of swatches) b.setAttribute('aria-pressed', b.dataset.orgColor === orgColor ? 'true' : 'false');
      if (noneBtn) noneBtn.setAttribute('aria-pressed', orgColor ? 'false' : 'true');
      if (customColor && orgColor) customColor.value = orgColor;
    };
    for (const b of swatches) b.addEventListener('click', () => { orgColor = b.dataset.orgColor; syncColor(); });
    if (noneBtn) noneBtn.addEventListener('click', () => { orgColor = ''; syncColor(); });
    if (customColor) customColor.addEventListener('input', () => { orgColor = customColor.value; syncColor(); });
    syncColor();
    const prevFocus = document.activeElement;
    let closed = false;
    const close = (value) => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      root.innerHTML = '';
      resolve(value);
      if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* noop */ } }
    };
    async function save() {
      const subject = subjInput.value.trim();
      const tags = tagsInput.value.split(',').map((x) => x.trim().replace(/^#+/, '').trim()).filter(Boolean);
      const groupIds = $$('.org-group-checkbox', root).filter((c) => c.checked).map((c) => c.value);
      const saveBtn = $('#orgSave', root);
      if (saveBtn) saveBtn.disabled = true;
      try {
        const r = await apiJSON('/sessions/' + encodeURIComponent(session.id), 'PATCH', {
          subject, tags, color: orgColor, listen_status: statusInput.value, group_ids: groupIds,
        });
        if (r.session) Object.assign(session, r.session);
        else { session.subject = subject; session.tags = tags; }
        const idx = (state.sessions || []).findIndex((x) => x.id === session.id);
        if (idx >= 0 && r.summary) state.sessions[idx] = { ...state.sessions[idx], ...r.summary };
        toast('Sbobina aggiornata', 'success', { timeout: 1800 });
        close(true);
      } catch (e) {
        toast(e.message, 'error');
        if (saveBtn) saveBtn.disabled = false;
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      else if (e.key === 'Enter' && (e.target === subjInput || e.target === tagsInput)) { e.preventDefault(); save(); }
    };
    document.addEventListener('keydown', onKey);
    $('.modal-backdrop', root).addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) close(false); });
    $('#orgCancel', root).addEventListener('click', () => close(false));
    $('#orgSave', root).addEventListener('click', save);
    $$('[data-org-tag]', root).forEach((b) => b.addEventListener('click', () => {
      const parts = tagsInput.value.split(',').map((x) => x.trim()).filter(Boolean);
      if (!parts.some((x) => x.toLowerCase() === b.dataset.orgTag.toLowerCase())) parts.push(b.dataset.orgTag);
      tagsInput.value = parts.join(', ');
      tagsInput.focus();
    }));
    subjInput.focus();
    subjInput.select();
  });
}
function speakerEditorModal(session) {
  return new Promise((resolve) => {
    const root = document.getElementById('modalRoot');
    if (!root) { resolve(false); return; }
    const ids = Array.from(new Set((session.segments || [])
      .map((s) => s.speaker)
      .filter((x) => x !== null && x !== undefined)
      .map(Number))).sort((a, b) => a - b);
    if (!ids.length) { resolve(false); return; }
    const counts = {};
    for (const s of session.segments || []) {
      if (s.speaker !== null && s.speaker !== undefined) counts[s.speaker] = (counts[s.speaker] || 0) + 1;
    }
    const names = session.speaker_names || {};
    root.innerHTML = `<div class="modal-backdrop" role="presentation">
      <div class="modal modal-speakers" role="dialog" aria-modal="true" aria-labelledby="speakersModalTitle">
        <h3 id="speakersModalTitle">Nomi e colori degli interlocutori</h3>
        <p>Dai un nome riconoscibile a ogni voce (es. «Docente», «Studenti») e scegli il colore del chip. Le modifiche valgono per tutta la sbobina e compaiono anche negli export.</p>
        <div class="speaker-edit-list">
          ${ids.map((id) => `<div class="speaker-edit-row" data-sp="${id}">
            <input type="color" class="speaker-color-input" value="${speakerColorHex(session, id)}" aria-label="Colore per ${esc(speakerLabelFor(session, id))}">
            <input type="text" class="input speaker-name-input" maxlength="50" placeholder="Interlocutore ${id + 1}" value="${esc(names[String(id)] || '')}" aria-label="Nome per interlocutore ${id + 1}" autocomplete="off">
            <span class="speaker-edit-count">${counts[id] || 0} frasi</span>
          </div>`).join('')}
        </div>
        <p class="modal-hint">Lascia vuoto il nome per usare quello predefinito («Interlocutore N»).</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" id="speakersCancel" type="button">Annulla</button>
          <button class="btn btn-primary" id="speakersSave" type="button">Salva interlocutori</button>
        </div>
      </div>
    </div>`;
    const prevFocus = document.activeElement;
    let closed = false;
    const close = (value) => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      root.innerHTML = '';
      resolve(value);
      if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* noop */ } }
    };
    async function save() {
      const namesOut = {}, colorsOut = {};
      for (const row of $$('.speaker-edit-row', root)) {
        const id = row.dataset.sp;
        const name = $('.speaker-name-input', row).value.trim();
        const color = $('.speaker-color-input', row).value;
        if (name) namesOut[id] = name;
        if (validHexColor(color)) colorsOut[id] = color;
      }
      const btn = $('#speakersSave', root);
      if (btn) btn.disabled = true;
      try {
        const r = await apiJSON('/sessions/' + encodeURIComponent(session.id), 'PATCH', { speaker_names: namesOut, speaker_colors: colorsOut });
        if (r.session) Object.assign(session, r.session);
        toast('Interlocutori aggiornati', 'success', { timeout: 1800 });
        close(true);
      } catch (e) {
        toast(e.message, 'error');
        if (btn) btn.disabled = false;
      }
    }
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(false); } };
    document.addEventListener('keydown', onKey);
    $('.modal-backdrop', root).addEventListener('mousedown', (e) => { if (e.target === e.currentTarget) close(false); });
    $('#speakersCancel', root).addEventListener('click', () => close(false));
    $('#speakersSave', root).addEventListener('click', save);
    const first = $('.speaker-name-input', root);
    if (first) first.focus();
  });
}

function initSessionView(session, keypoints = []) {
  const ac = new AbortController();
  onCleanup(() => ac.abort());

  const audio = new Audio();
  audio.preload = 'auto';
  const restoreAudio = sessionAudioMemo && sessionAudioMemo.sid === session.id ? sessionAudioMemo : null;
  const peaks = Array.isArray(session.peaks) ? session.peaks : [];
  const sv = {
    session, audio, peaks, duration: Number(session.duration) || 0,
    flat: [], segEls: $$('#transcript .seg'),
    activeSeg: -1, activeWord: -1,
    follow: state.settings.auto_scroll !== false,
    raf: null, dragging: false, dragWasPlaying: false, hoverRatio: null,
    disposed: false, canvas: $('#waveCanvas'), ctx: null, ro: null,
    matches: [], matchIndex: 0, suppressScroll: true,
  };
  state.sessionView = sv;
  const prepareBtn = document.getElementById('btnPrepareAll');
  if (prepareBtn) prepareBtn.addEventListener('click', async () => {
    const old = prepareBtn.innerHTML;
    prepareBtn.disabled = true;
    prepareBtn.innerHTML = `${icon('loader', 'spin')} Preparo…`;
    try {
      const r = await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/prepare', 'POST');
      const c = r.counts || {};
      const parts = [`${c.keypoints || 0} punti chiave`, `${c.suggestions || 0} domande`, `${c.exercises || 0} esercizi`];
      if (Array.isArray(r.tags_added) && r.tags_added.length) parts.push('tag: ' + r.tags_added.join(', '));
      if (r.comparison === 'generated') parts.push('confronto creato');
      else if (r.comparison === 'existing') parts.push('confronto già presente');
      else if (r.comparison === 'error') parts.push('confronto non riuscito');
      toast('Preparazione pronta: ' + parts.join(' · '), 'success', { timeout: 7000 });
      await onRoute();
    } catch (err) {
      toast(err.message || 'Preparazione non riuscita', 'error');
      prepareBtn.disabled = false;
      prepareBtn.innerHTML = old;
    }
  });
  (Array.isArray(keypoints) ? keypoints : []).forEach((k) => {
    const indices = (Array.isArray(k.segments) && k.segments.length) ? k.segments : [k.index];
    indices.forEach((idx) => {
      const el = sv.segEls[idx];
      if (el) { el.classList.add('is-keypoint'); el.dataset.keypoint = '1'; }
    });
  });

  $$('#transcript .w').forEach((el) => {
    const si = Number(el.dataset.s), wi = Number(el.dataset.w);
    const w = session.segments && session.segments[si] && session.segments[si].words && session.segments[si].words[wi];
    if (!w) return;
    sv.flat.push({ start: Number(w.start) || 0, end: Number(w.end) || 0, el });
  });
  sv.flat.sort((a, b) => a.start - b.start || a.end - b.end);
  sv.ctx = sv.canvas ? sv.canvas.getContext('2d') : null;

  /* ------------------------------------------------------------------ wave */
  function roundRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
    } else ctx.fillRect(x, y, w, h);
  }
  function drawWave() {
    if (sv.disposed) return;
    const c = sv.canvas, ctx = sv.ctx;
    if (!c || !ctx) return;
    const rect = c.getBoundingClientRect();
    const w = rect.width, h = rect.height;
    if (w < 8 || h < 8) return;
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement);
    const cv = (name, fb) => (cs.getPropertyValue(name) || fb).trim();
    const ink = cv('--ink', '#231f18'), accent = cv('--accent-strong', '#d7a51c');
    const soft = cv('--accent-soft', 'rgba(242,206,85,.34)'), line = cv('--line-strong', '#c8bca6');
    const dur = sv.duration || Number(audio.duration) || 0;
    const t = Number(audio.currentTime) || 0;
    const progress = dur > 0 ? clamp(t / dur, 0, 1) : 0;

    if (sv.activeSeg >= 0 && dur > 0) {
      const seg = session.segments[sv.activeSeg];
      if (seg) {
        const x0 = clamp((Number(seg.start) || 0) / dur, 0, 1) * w;
        const x1 = clamp((Number(seg.end) || 0) / dur, 0, 1) * w;
        ctx.fillStyle = soft;
        roundRect(ctx, x0, 3, Math.max(2, x1 - x0), h - 6, 5);
      }
    }
    if (peaks.length) {
      const n = Math.max(48, Math.floor(w / 5.2));
      const gap = (w / n) * 0.42;
      const bw = (w - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        const a = Math.floor((i * peaks.length) / n);
        const b = Math.max(a + 1, Math.min(peaks.length, Math.floor(((i + 1) * peaks.length) / n)));
        let v = 0;
        for (let j = a; j < b; j++) { const p = Number(peaks[j]) || 0; if (p > v) v = p; }
        const bh = Math.max(4, Math.pow(v, 0.86) * (h - 12));
        const x = i * (bw + gap), y = (h - bh) / 2;
        const played = (i + 0.5) / n <= progress;
        ctx.fillStyle = played ? accent : line;
        ctx.globalAlpha = played ? 1 : 0.72;
        roundRect(ctx, x, y, bw, bh, Math.min(bw / 2, 2.2));
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.7; ctx.fillStyle = line; ctx.fillRect(0, h / 2 - 1, w, 2); ctx.globalAlpha = 1;
    }
    const px = clamp(progress * w, 1, Math.max(1, w - 1));
    ctx.fillStyle = ink;
    ctx.fillRect(px - 1, 1, 2, h - 2);
    ctx.beginPath(); ctx.arc(px, 5.5, 4, 0, Math.PI * 2); ctx.fill();
    if (sv.hoverRatio != null) {
      const hx = sv.hoverRatio * w;
      ctx.strokeStyle = ink; ctx.globalAlpha = 0.32; ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(hx, 0); ctx.lineTo(hx, h); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
  }
  sv.drawWave = drawWave;

  /* ------------------------------------------------------------------ time */
  function setPlayIcon(playing) {
    const b = $('#btnPlay');
    if (!b) return;
    b.innerHTML = playing ? icon('pause') : icon('play', 'play-offset');
    b.setAttribute('aria-label', playing ? 'Metti in pausa' : 'Riproduci');
  }
  function syncTime() {
    if (sv.disposed) return;
    const t = Number(audio.currentTime) || 0;
    const cur = $('#curTime'); if (cur) cur.textContent = fmtDuration(t);
    const dur = sv.duration || Number(audio.duration) || 0;
    const durEl = $('#durTime'); if (durEl && dur) durEl.textContent = fmtDuration(dur);
    const segs = session.segments || [];
    let lo = 0, hi = segs.length - 1, si = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if ((Number(segs[mid].start) || 0) <= t) { si = mid; lo = mid + 1; } else hi = mid - 1;
    }
    let segChanged = false, wordChanged = false;
    if (si !== sv.activeSeg) {
      if (sv.activeSeg >= 0 && sv.segEls[sv.activeSeg]) sv.segEls[sv.activeSeg].classList.remove('is-active');
      sv.activeSeg = si;
      segChanged = true;
      if (si >= 0) {
        const el = sv.segEls[si];
        if (el) el.classList.add('is-active');
      }
    }
    let wi = -1; lo = 0; hi = sv.flat.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sv.flat[mid].start <= t) { wi = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (wi >= 0 && t > sv.flat[wi].end + 0.06) wi = -1;
    if (wi !== sv.activeWord) {
      if (sv.activeWord >= 0 && sv.flat[sv.activeWord]) sv.flat[sv.activeWord].el.classList.remove('is-active');
      sv.activeWord = wi;
      wordChanged = true;
      if (wi >= 0) sv.flat[wi].el.classList.add('is-active');
    }
    if (sv.follow && !sv.dragging && !sv.suppressScroll && (wordChanged || segChanged)) {
      // Segui la lettura parola per parola: tieni la parola attiva dentro una
      // fascia comoda, scorrendo solo quando sta per uscire (niente salti a
      // ogni singola parola).
      const target = (wi >= 0 && sv.flat[wi]) ? sv.flat[wi].el : (si >= 0 ? sv.segEls[si] : null);
      if (target) {
        const scroller = document.getElementById('main');
        const box = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
        const r = target.getBoundingClientRect();
        const topGuard = 190;   // sotto il lettore sticky
        const bottomGuard = 120;
        if (r.top < box.top + topGuard || r.bottom > box.bottom - bottomGuard) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
  }
  function frame() {
    sv.raf = null;
    if (sv.disposed) return;
    syncTime();
    drawWave();
    if (!audio.paused && !audio.ended) sv.raf = requestAnimationFrame(frame);
  }
  function kick() { if (sv.raf == null && !sv.disposed) sv.raf = requestAnimationFrame(frame); }

  /* ------------------------------------------------------------------ controlli */
  function seekTo(t) {
    const dur = sv.duration || Number(audio.duration) || 0;
    if (!(dur > 0)) return;
    const nt = clamp(t, 0, Math.max(0, dur - 0.02));
    try { audio.currentTime = nt; } catch (e) { /* noop */ }
    syncTime();
    drawWave();
  }
  function seekAndPlay(t) {
    seekTo(t);
    if (audio.paused) audio.play().catch(() => {});
  }
  async function togglePlay() {
    if (sv.disposed) return;
    if (audio.paused) {
      if (audio.ended || (sv.duration && audio.currentTime >= sv.duration - 0.05)) audio.currentTime = 0;
      try { await audio.play(); }
      catch (err) { if (!err || err.name !== 'AbortError') toast("Non riesco a riprodurre l'audio.", 'error'); }
    } else audio.pause();
  }

  $('#btnPlay').addEventListener('click', togglePlay);
  $('#btnBack5').addEventListener('click', () => seekTo((Number(audio.currentTime) || 0) - 5));
  $('#btnFwd5').addEventListener('click', () => seekTo((Number(audio.currentTime) || 0) + 5));

  let rate = RATES.includes(Number(state.settings.playback_rate)) ? Number(state.settings.playback_rate) : 1;
  audio.playbackRate = rate;
  const speedBtn = $('#btnSpeed');
  if (speedBtn) speedBtn.textContent = speedLabel(rate);
  if (speedBtn) speedBtn.addEventListener('click', () => {
    const i = RATES.indexOf(rate);
    rate = RATES[(i + 1) % RATES.length];
    audio.playbackRate = rate;
    speedBtn.textContent = speedLabel(rate);
    state.settings.playback_rate = rate;
    apiJSON('/settings', 'PATCH', { playback_rate: rate }).catch(() => {});
  });

  const followBtn = $('#btnFollow');
  if (followBtn) followBtn.addEventListener('click', () => {
    sv.follow = !sv.follow;
    followBtn.classList.toggle('is-on', sv.follow);
    followBtn.setAttribute('aria-pressed', sv.follow ? 'true' : 'false');
    state.settings.auto_scroll = sv.follow;
    apiJSON('/settings', 'PATCH', { auto_scroll: sv.follow }).catch(() => {});
    if (sv.follow) {
      const target = (sv.activeWord >= 0 && sv.flat[sv.activeWord])
        ? sv.flat[sv.activeWord].el
        : (sv.activeSeg >= 0 ? sv.segEls[sv.activeSeg] : null);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  audio.addEventListener('play', () => { setPlayIcon(true); kick(); });
  audio.addEventListener('pause', () => { setPlayIcon(false); syncTime(); drawWave(); });
  audio.addEventListener('ended', () => { setPlayIcon(false); syncTime(); drawWave(); });
  audio.addEventListener('loadedmetadata', () => {
    const d = Number(audio.duration);
    if (d > 0 && (!sv.duration || Math.abs(d - sv.duration) > 0.5)) sv.duration = d;
    if (restoreAudio && !restoreAudio.used) {
      restoreAudio.used = true;
      const maxT = Math.max(0, (d || sv.duration || 0) - 0.05);
      try { audio.currentTime = Math.max(0, Math.min(Number(restoreAudio.time) || 0, maxT)); } catch (e) { /* noop */ }
      if (restoreAudio.playing) audio.play().catch(() => {});
      sessionAudioMemo = null;
    }
    syncTime(); drawWave();
  });
  audio.addEventListener('error', () => toast("Non riesco a caricare l'audio di questa sbobina.", 'error'));

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const tgt = e.target;
    const tag = (tgt && tgt.tagName ? tgt.tagName : '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (tgt && tgt.isContentEditable)) return;
    if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo((Number(audio.currentTime) || 0) - 5); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); seekTo((Number(audio.currentTime) || 0) + 5); }
  }, { signal: ac.signal });

  /* ------------------------------------------------------------------ forma d'onda: interazione */
  if (sv.canvas) {
    const canvas = sv.canvas;
    const tip = $('#waveTip');
    const ratioOf = (e) => {
      const r = canvas.getBoundingClientRect();
      return clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
    };
    const showTip = (ratio) => {
      if (!tip) return;
      tip.hidden = false;
      tip.textContent = fmtDuration(ratio * (sv.duration || 0));
      const r = canvas.getBoundingClientRect();
      tip.style.left = clamp(ratio * r.width, 26, Math.max(26, r.width - 26)) + 'px';
    };
    const hideTip = () => { if (tip) tip.hidden = true; };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      sv.dragging = true;
      sv.dragWasPlaying = !audio.paused;
      if (sv.dragWasPlaying) audio.pause();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      const ratio = ratioOf(e);
      sv.hoverRatio = ratio; showTip(ratio);
      seekTo(ratio * (sv.duration || 0));
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      const ratio = ratioOf(e);
      if (sv.dragging) seekTo(ratio * (sv.duration || 0));
      sv.hoverRatio = ratio; showTip(ratio); drawWave();
    });
    const finishDrag = (e) => {
      if (!sv.dragging) return;
      sv.dragging = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
      if (sv.dragWasPlaying) audio.play().catch(() => {});
      sv.dragWasPlaying = false;
    };
    canvas.addEventListener('pointerup', finishDrag);
    canvas.addEventListener('pointercancel', finishDrag);
    canvas.addEventListener('pointerleave', () => {
      if (sv.dragging) return;
      sv.hoverRatio = null; hideTip(); drawWave();
    });
    if ('ResizeObserver' in window) {
      sv.ro = new ResizeObserver(() => drawWave());
      sv.ro.observe(canvas);
    }
  }

  /* ------------------------------------------------------------------ trascrizione: click */
  const transcript = $('#transcript');
  let editingTranscript = false;
  const recallText = $('#recallText');
  const recallCount = $('#recallCount');
  const btnRecallSave = $('#btnRecallSave');
  const btnRecallDelete = $('#btnRecallDelete');
  const recallWords = () => (recallText && recallText.value.trim() ? recallText.value.trim().split(/\s+/).filter(Boolean).length : 0);
  if (recallText) recallText.addEventListener('input', () => { if (recallCount) recallCount.textContent = recallWords() + (recallWords() === 1 ? ' parola' : ' parole'); });
  if (btnRecallSave) btnRecallSave.addEventListener('click', async () => {
    const text = recallText ? recallText.value.trim() : '';
    if (!text) { if (recallText) recallText.focus(); toast('Scrivi almeno qualche parola su cosa hai capito', 'error'); return; }
    btnRecallSave.disabled = true;
    try {
      const r = await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/self-explanation', 'PUT', { text });
      session.self_explanation = r.self_explanation || null;
      toast('Auto-spiegazione salvata: confronta con i Punti chiave', 'success', { timeout: 2200 });
      await onRoute();
      const kp = document.getElementById('keypoints');
      if (kp) kp.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      btnRecallSave.disabled = false;
      toast(err.message || 'Non sono riuscito a salvare l’auto-spiegazione', 'error');
    }
  });
  if (btnRecallDelete) btnRecallDelete.addEventListener('click', async () => {
    btnRecallDelete.disabled = true;
    try {
      await api('/sessions/' + encodeURIComponent(session.id) + '/self-explanation', { method: 'DELETE' });
      session.self_explanation = null;
      await onRoute();
    } catch (err) {
      btnRecallDelete.disabled = false;
      toast(err.message || 'Non sono riuscito a cancellare l’auto-spiegazione', 'error');
    }
  });
  const diarBtn = $('#btnDiarize');
  const diarLabel = $('#btnDiarizeLabel');
  let diarPoll = null;
  let diarPollBusy = false;
  const setDiarLabel = (txt) => { if (diarLabel) diarLabel.textContent = txt; };
  const stopDiarPoll = () => { if (diarPoll) { clearInterval(diarPoll); diarPoll = null; } };
  ac.signal.addEventListener('abort', stopDiarPoll);
  async function pollDiarization() {
    if (diarPollBusy) return;
    diarPollBusy = true;
    try {
      const st = await api('/sessions/' + encodeURIComponent(session.id) + '/diarization');
      if (st.state === 'done') {
        stopDiarPoll();
        toast('Interlocutori riconosciuti', 'success', { timeout: 2600 });
        await onRoute();
      } else if (st.state === 'error') {
        stopDiarPoll();
        if (diarBtn) diarBtn.disabled = false;
        setDiarLabel('Riconosci chi parla');
        toast(st.error || 'Riconoscimento interlocutori non riuscito', 'error');
      } else if (st.state === 'running') {
        const pct = Math.round((Number(st.progress) || 0) * 100);
        setDiarLabel('Riconosco chi parla… ' + pct + '%');
      } else if (st.state === 'unavailable') {
        stopDiarPoll();
        if (diarBtn) diarBtn.disabled = true;
        setDiarLabel('Modelli voci non disponibili');
      }
    } catch (e) { /* rete locale: riprova al prossimo giro */ }
    finally { diarPollBusy = false; }
  }
  const startDiarPoll = () => { if (!diarPoll) diarPoll = setInterval(pollDiarization, 1500); };
  if (diarBtn) diarBtn.addEventListener('click', async () => {
    if (diarBtn.disabled) return;
    diarBtn.disabled = true;
    setDiarLabel('Riconosco chi parla… 0%');
    try {
      const st = await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/diarize', 'POST');
      if (st && st.state === 'running') startDiarPoll(); else await pollDiarization();
    } catch (e) {
      diarBtn.disabled = false;
      setDiarLabel('Riconosci chi parla');
      toast(e.message || 'Riconoscimento interlocutori non riuscito', 'error');
    }
  });
  if (session.diarization_state && session.diarization_state.state === 'running') startDiarPoll();
  const speakerFilter = $('#speakerFilter');
  if (speakerFilter) speakerFilter.addEventListener('change', () => {
    const want = speakerFilter.value;
    sv.segEls.forEach((el, i) => {
      const sp = session.segments[i] && session.segments[i].speaker;
      el.classList.toggle('is-speaker-hidden', want !== 'all' && String(sp) !== want);
    });
  });
  const speakersEditBtn = $('#btnEditSpeakers');
  if (speakersEditBtn) speakersEditBtn.addEventListener('click', async () => {
    const changed = await speakerEditorModal(session);
    if (changed) await onRoute();
  });
  async function markUnclear(segIndex) {
    const existing = (session.unclear_points || []).find((p) => Number(p.seg) === segIndex && !p.resolved);
    try {
      if (existing) {
        await api('/sessions/' + encodeURIComponent(session.id) + '/unclear/' + encodeURIComponent(existing.id), { method: 'DELETE' });
        toast('Segno «?» rimosso', 'success', { timeout: 1600 });
      } else {
        const r = await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/unclear', 'POST', { segment: segIndex });
        session.unclear_points = r.unclear_points || session.unclear_points || [];
        toast('Punto segnato: scrivi la domanda in Studio → Domande', 'success', {
          timeout: 4200,
          action: { label: 'Apri', onClick: () => { location.hash = '#/session/' + encodeURIComponent(session.id) + '/studio/domande'; } },
        });
      }
      await onRoute();
    } catch (err) {
      toast(err.message || 'Non sono riuscito a segnare il punto', 'error');
    }
  }
  const unclearEl = $('#unclear');
  if (unclearEl) {
    unclearEl.addEventListener('click', async (e) => {
      const jump = e.target.closest('[data-unclear-jump]');
      if (jump) { seekAndPlay(Number(jump.dataset.unclearJump) + 0.01); return; }
      const item = e.target.closest('.unclear-item');
      const point = item ? (session.unclear_points || []).find((p) => p.id === item.dataset.uid) : null;
      const resolve = e.target.closest('[data-unclear-resolve]');
      if (resolve && point) {
        try {
          await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/unclear/' + encodeURIComponent(point.id), 'PATCH', { resolved: !point.resolved });
          await onRoute();
        } catch (err) { toast(err.message || 'Non sono riuscito ad aggiornare la domanda', 'error'); }
        return;
      }
      const del = e.target.closest('[data-unclear-delete]');
      if (del && point) {
        try {
          await api('/sessions/' + encodeURIComponent(session.id) + '/unclear/' + encodeURIComponent(point.id), { method: 'DELETE' });
          await onRoute();
        } catch (err) { toast(err.message || 'Non sono riuscito a eliminare il punto', 'error'); }
      }
    });
    for (const inp of $$('[data-unclear-note]', unclearEl)) {
      inp.addEventListener('change', async () => {
        const item = inp.closest('.unclear-item');
        if (!item) return;
        try {
          const r = await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/unclear/' + encodeURIComponent(item.dataset.uid), 'PATCH', { note: inp.value });
          const p = (session.unclear_points || []).find((x) => x.id === item.dataset.uid);
          if (p && r.point) p.note = r.point.note || '';
          toast('Domanda salvata', 'success', { timeout: 1300 });
        } catch (err) { toast(err.message || 'Salvataggio della domanda non riuscito', 'error'); }
      });
    }
    const copyUnclear = $('#btnCopyUnclear', unclearEl);
    if (copyUnclear) copyUnclear.addEventListener('click', async () => {
      const text = unclearQuestionsText(session);
      if (!text) { toast('Nessuna domanda aperta da copiare', 'error'); return; }
      try {
        await navigator.clipboard.writeText(text);
        toast('Domande copiate: incollale in una email o nota', 'success', { timeout: 2600 });
      } catch (err) {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); toast('Domande copiate: incollale in una email o nota', 'success', { timeout: 2600 }); }
        catch (e2) { toast('Non riesco a copiare le domande.', 'error'); }
        ta.remove();
      }
    });
  }
  const suggestionsEl = $('#suggestions');
  if (suggestionsEl) suggestionsEl.addEventListener('click', async (e) => {
    const jump = e.target.closest('[data-suggestion-jump]');
    if (jump) { seekAndPlay(Number(jump.dataset.suggestionJump) + 0.01); return; }
    const save = e.target.closest('[data-suggestion-save]');
    if (!save) return;
    const seg = Number(save.dataset.suggestionSave);
    const question = (save.dataset.suggestionText || '').trim();
    if (!Number.isFinite(seg) || !question) return;
    const existing = (session.unclear_points || []).find((p) => Number(p.seg) === seg && !p.resolved);
    if (existing && (existing.note || '').includes(question)) {
      toast('Questa domanda è già tra i punti da chiarire', 'success', { timeout: 1800 });
      return;
    }
    try {
      if (existing) {
        const merged = existing.note ? existing.note.replace(/\s+$/, '') + '\n' + question : question;
        await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/unclear/' + encodeURIComponent(existing.id), 'PATCH', { note: merged });
      } else {
        await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/unclear', 'POST', { segment: seg, note: question });
      }
      toast('Domanda aggiunta ai punti da chiarire', 'success', { timeout: 2000 });
      await onRoute();
    } catch (err) {
      toast(err.message || 'Non sono riuscito ad aggiungere la domanda', 'error');
    }
  });
  const exercisesEl = $('#exercises');
  if (exercisesEl) exercisesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ex-option]');
    if (!btn) return;
    const card = btn.closest('.exercise');
    if (!card || card.classList.contains('is-correct')) return;
    const fb = $('.exercise-feedback', card);
    const idx = Number(btn.dataset.exOption);
    const correct = Number(card.dataset.exCorrect);
    if (idx === correct) {
      card.classList.add('is-correct');
      btn.classList.add('is-correct');
      if (fb) fb.classList.remove('is-bad');
      if (fb) { fb.hidden = false; fb.textContent = 'Esatto! ' + (card.dataset.exExplanation || ''); }
      for (const b of $$('.exercise-option', card)) b.disabled = true;
    } else {
      btn.classList.add('is-wrong');
      if (fb) fb.classList.add('is-bad');
      if (fb) { fb.hidden = false; fb.textContent = 'Non è questa: riprova.'; }
    }
  });
  if (transcript) transcript.addEventListener('click', async (e) => {
    if (editingTranscript) return;
    const qBtn = e.target.closest('.seg-question');
    if (qBtn) { e.preventDefault(); e.stopPropagation(); await markUnclear(Number(qBtn.dataset.unclearSeg)); return; }
    const wEl = e.target.closest('.w');
    if (wEl && transcript.contains(wEl)) {
      const si = Number(wEl.dataset.s), wi = Number(wEl.dataset.w);
      const w = session.segments && session.segments[si] && session.segments[si].words && session.segments[si].words[wi];
      if (w) seekAndPlay(Number(w.start) + 0.01);
      return;
    }
    const segEl = e.target.closest('.seg');
    if (segEl) {
      const seg = session.segments[Number(segEl.dataset.i)];
      if (seg) seekAndPlay(Number(seg.start) + 0.01);
    }
  });
  const editBar = $('#transcriptEditBar');
  const editTranscriptBtn = $('#btnEditTranscript');
  const saveTranscriptBtn = $('#btnSaveTranscript');
  const editState = $('#transcriptEditState');

  function enterTranscriptEdit() {
    if (!transcript || editingTranscript) return;
    editingTranscript = true;
    sv.suppressScroll = true;
    try { audio.pause(); } catch (e) { /* noop */ }
    transcript.classList.add('is-editing');
    sv.segEls.forEach((el, i) => {
      const p = el.querySelector('.seg-text');
      if (!p) return;
      p.dataset.origHtml = p.innerHTML;
      p.textContent = (session.segments[i] && session.segments[i].text) || '';
      p.setAttribute('contenteditable', 'true');
      p.setAttribute('spellcheck', 'true');
      p.setAttribute('role', 'textbox');
      p.setAttribute('aria-label', 'Frase ' + (i + 1) + ' della trascrizione');
      p.classList.add('seg-edit-text');
    });
    if (editBar) editBar.hidden = false;
    if (editTranscriptBtn) editTranscriptBtn.hidden = true;
    if (editState) editState.textContent = 'Modifiche non ancora salvate';
    const first = sv.segEls[0] && sv.segEls[0].querySelector('.seg-text');
    if (first) first.focus();
  }

  async function saveTranscriptEdits() {
    if (!editingTranscript) return;
    const updates = [];
    for (let i = 0; i < sv.segEls.length; i++) {
      const p = sv.segEls[i].querySelector('.seg-text');
      if (!p) continue;
      const txt = String(p.innerText || '').replace(/\s+/g, ' ').trim();
      const old = String((session.segments[i] && session.segments[i].text) || '').replace(/\s+/g, ' ').trim();
      if (!txt) { toast('Una frase non può essere vuota.', 'error'); return; }
      if (txt !== old) updates.push({ index: i, text: txt });
    }
    if (!updates.length) { toast('Nessuna modifica da salvare.', 'info', { timeout: 2000 }); return; }
    if (saveTranscriptBtn) saveTranscriptBtn.disabled = true;
    if (editState) editState.textContent = 'Salvataggio…';
    try {
      await apiJSON('/sessions/' + encodeURIComponent(session.id) + '/transcript', 'PUT', { segments: updates });
      editingTranscript = false;
      toast('Trascrizione salvata', 'success', { timeout: 2200 });
      await onRoute();
    } catch (e) {
      toast(e.message, 'error');
      if (saveTranscriptBtn) saveTranscriptBtn.disabled = false;
      if (editState) editState.textContent = 'Salvataggio non riuscito';
    }
  }

  if (editTranscriptBtn) editTranscriptBtn.addEventListener('click', enterTranscriptEdit);
  if (saveTranscriptBtn) saveTranscriptBtn.addEventListener('click', saveTranscriptEdits);
  const cancelTranscriptBtn = $('#btnCancelTranscript');
  if (cancelTranscriptBtn) cancelTranscriptBtn.addEventListener('click', () => {
    if (!editingTranscript) return;
    editingTranscript = false;
    onRoute();
  });
  if (transcript) transcript.addEventListener('keydown', (e) => {
    if (!editingTranscript) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); saveTranscriptEdits(); }
    else if (e.key === 'Escape') { e.preventDefault(); editingTranscript = false; onRoute(); }
  });
  if (transcript) transcript.addEventListener('input', () => {
    if (editState) editState.textContent = 'Modifiche non ancora salvate';
  });
  const kpSection = document.getElementById('keypoints');
  if (kpSection) kpSection.addEventListener('click', (e) => {
    const item = e.target.closest('.kp-item');
    if (item) seekAndPlay(Number(item.dataset.start) + 0.01);
  });

  /* ------------------------------------------------------------------ ricerca */
  const searchInput = $('#searchInput');
  if (searchInput) {
    const countEl = $('#searchCount'), navEl = $('#searchNav');
    const updateCount = () => {
      if (!countEl) return;
      if (!searchInput.value.trim()) { countEl.textContent = ''; return; }
      if (!sv.matches.length) { countEl.textContent = 'Nessun risultato'; return; }
      countEl.textContent = `${sv.matches.length} ${sv.matches.length === 1 ? 'frase' : 'frasi'}` +
        (sv.matches.length > 1 ? ` · ${sv.matchIndex + 1}/${sv.matches.length}` : '');
    };
    const runSearch = () => {
      const nq = normalize(searchInput.value.trim());
      sv.matches = [];
      if (nq) session.segments.forEach((s, i) => { if (normalize(s.text || '').includes(nq)) sv.matches.push(i); });
      sv.matchIndex = 0;
      sv.segEls.forEach((el, i) => el.classList.toggle('is-match', sv.matches.includes(i)));
      if (navEl) navEl.hidden = sv.matches.length < 2;
      updateCount();
      if (nq.length >= 2 && sv.matches.length) {
        const el = sv.segEls[sv.matches[0]];
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    searchInput.addEventListener('input', debounce(runSearch, 130));
    const jump = (delta) => {
      if (!sv.matches.length) return;
      sv.matchIndex = (sv.matchIndex + delta + sv.matches.length) % sv.matches.length;
      const el = sv.segEls[sv.matches[sv.matchIndex]];
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      updateCount();
    };
    const prev = $('#searchPrev'), next = $('#searchNext');
    if (prev) prev.addEventListener('click', () => jump(-1));
    if (next) next.addEventListener('click', () => jump(1));
  }

  /* ------------------------------------------------------------------ copia / esporta */
  const copyBtn = $('#btnCopy');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const text = (session.segments || []).map((s) => (s.text || '').trim()).filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      toast('Testo copiato negli appunti', 'success', { timeout: 2000 });
    } catch (err) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Testo copiato negli appunti', 'success', { timeout: 2000 }); }
      catch (e2) { toast('Non riesco a copiare il testo.', 'error'); }
      ta.remove();
    }
  });

  const exportBtn = $('#btnExport'), exportMenu = $('#exportMenu');
  if (exportBtn && exportMenu) {
    const closeMenu = () => { exportMenu.hidden = true; exportBtn.setAttribute('aria-expanded', 'false'); };
    exportBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = exportMenu.hidden;
      exportMenu.hidden = !open;
      exportBtn.setAttribute('aria-expanded', String(open));
    });
    exportMenu.addEventListener('click', (e) => {
      const b = e.target.closest('[data-export]');
      if (!b) return;
      closeMenu();
      doExport(session, b.dataset.export);
    });
    document.addEventListener('click', (e) => {
      if (!exportMenu.hidden && !e.target.closest('.menu-wrap')) closeMenu();
    }, { signal: ac.signal });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); }, { signal: ac.signal });
  }

  /* ------------------------------------------------------------------ titolo */
  const editBtn = $('#btnEditTitle');
  if (editBtn) editBtn.addEventListener('click', () => startTitleEdit(session));
  const titleEl = $('#sessionTitle');
  if (titleEl) titleEl.addEventListener('dblclick', () => startTitleEdit(session));
  wireSessionOrg(session);

  /* ------------------------------------------------------------------ avvio */
  audio.src = '/api/sessions/' + encodeURIComponent(session.id) + '/audio';
  syncTime();
  sv.suppressScroll = false;
  requestAnimationFrame(drawWave);

  onCleanup(() => {
    if (['session', 'session-study'].includes((state.route && state.route.name) || '')) {
      const t = Number(audio.currentTime) || 0;
      if (t > 0.05) sessionAudioMemo = { sid: session.id, time: t, playing: !audio.paused && !audio.ended };
    }
    sv.disposed = true;
    if (sv.raf) cancelAnimationFrame(sv.raf);
    if (sv.ro) sv.ro.disconnect();
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) { /* noop */ }
  });
}

/* --------------------------------------------------------------------------
   LIVE — registrazione, trascrizione in diretta, polling
   -------------------------------------------------------------------------- */
let livePollTimer = null;
let livePollToken = 0;

function liveStoredId() { try { return sessionStorage.getItem('sbobina.liveId') || ''; } catch (e) { return ''; } }
function storeLiveId(id) {
  try { if (id) sessionStorage.setItem('sbobina.liveId', id); else sessionStorage.removeItem('sbobina.liveId'); }
  catch (e) { /* noop */ }
}

function languageOptions(selected) {
  return (state.meta?.languages || []).filter((l) => l.code === 'it').map((l) =>
    `<option value="${esc(l.code)}" ${l.code === selected ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
}
function modelOptions(selected) {
  return (state.meta?.models || []).map((m) =>
    `<option value="${esc(m.id)}" ${m.id === selected ? 'selected' : ''}>${esc(m.name)} — ${esc(m.size)} · ${esc(m.speed)}${m.available ? '' : ' (da scaricare)'}</option>`).join('');
}
function deviceOptions(selected) {
  const devs = state.meta?.devices || [];
  let html = `<option value="">Microfono predefinito</option>`;
  devs.forEach((d) => {
    const sel = String(selected) === String(d.index) ? ' selected' : '';
    const host = d.hostapi ? ` · ${esc(d.hostapi)}` : '';
    html += `<option value="${esc(d.index)}"${sel}>${esc(d.name)}${host}</option>`;
  });
  return html;
}

function applyLiveScalars(dst, src) {
  for (const k of Object.keys(src || {})) { if (k !== 'segments') dst[k] = src[k]; }
}

function liveIdleHTML() {
  const s = state.settings;
  const busyJob = !!(state.job && ['uploading', 'queued', 'decoding', 'transcribing'].includes(state.job.status));
  const devs = state.meta?.devices || [];
  const selDevice = (s.audio_device != null && devs.some((d) => d.index === s.audio_device)) ? s.audio_device : '';
  const errHtml = state.liveError
    ? `<div class="live-inline-error" role="alert">${icon('alert')}<div>${esc(state.liveError)}</div></div>` : '';
  const busyHtml = busyJob
    ? `<div class="live-inline-error">${icon('info')}<div>C'è una trascrizione in corso: potrai avviare il live quando finisce. <a href="#/new" style="font-weight:700;text-decoration:underline">Vai alla sbobina in arrivo</a></div></div>` : '';
  return `<div class="live-view live-idle">
    <div class="eyebrow">Dal vivo</div>
    <h1 class="display">La lezione,<br><em>mentre accade.</em></h1>
    <p class="hero-sub">Accendi il microfono: Sbobina ascolta, trascrive e costruisce la tua sbobina mentre parli. Alla fine potrai riascoltare ogni frase.</p>
    <div class="live-idle-grid">
      <div class="live-setup">
        <div class="live-setup-head">
          <div class="live-orb" aria-hidden="true">${icon('mic')}</div>
          <div><h2>Nuova registrazione</h2><p>Dal microfono del tuo computer</p></div>
        </div>
        <div id="liveErrorSlot">${errHtml}</div>
        ${busyHtml}
        <label class="field"><span>Titolo (facoltativo)</span>
          <input class="input" id="liveTitleInput" type="text" maxlength="150" placeholder="Es. Storia medievale — lezione 3" autocomplete="off">
        </label>
        <div class="field-row">
          <label class="field"><span>Lingua</span><select class="select" id="liveLanguage">${languageOptions(s.language)}</select></label>
          <label class="field"><span>Microfono</span><select class="select" id="liveDevice">${deviceOptions(selDevice)}</select></label>
        </div>
        <div class="live-model-line">
          <span>Modello live: <strong>${esc(modelLabel(s.live_model))}</strong> · trascrive mentre parli</span>
          <a href="#/settings">Cambia</a>
        </div>
        <button class="btn btn-primary btn-lg live-start-btn" id="btnStartLive" type="button" ${busyJob ? 'disabled' : ''}>${icon('mic')} Inizia a registrare</button>
        <p class="live-start-note">Potrai mettere in pausa e riprendere quando vuoi. L'audio resta sul tuo computer.</p>
      </div>
      <div class="live-tips">
        <div class="tip-item"><span class="tip-num">1</span><div><h4>Parla normalmente</h4><p>Sbobina rileva le frasi dal vivo e le trascrive mentre parli, con un'anteprima che si aggiorna.</p></div></div>
        <div class="tip-item"><span class="tip-num">2</span><div><h4>Segna i passaggi importanti</h4><p>Metti in pausa nei momenti di silenzio. Alla fine la registrazione è un'unica sbobina con il suo audio.</p></div></div>
        <div class="tip-item"><span class="tip-num">3</span><div><h4>Riascolta e ripassa</h4><p>Terminata la lezione potrai cliccare su ogni parola per riascoltare il momento esatto in cui è stata detta.</p></div></div>
        <div class="tip-item"><span class="tip-num">4</span><div><h4>Funziona senza connessione</h4><p>Il modello ${esc(modelLabel(s.live_model))} è già sul tuo computer: nessun audio viene inviato online.</p></div></div>
      </div>
    </div>
  </div>`;
}

function showLiveError(message) {
  state.liveError = message || null;
  const slot = document.getElementById('liveErrorSlot');
  if (!slot) return;
  slot.innerHTML = message
    ? `<div class="live-inline-error" role="alert">${icon('alert')}<div>${esc(message)}</div></div>` : '';
}

function wireLiveIdle() {
  const btn = $('#btnStartLive');
  if (btn) btn.addEventListener('click', startLiveFromForm);
}

async function startLiveFromForm() {
  const btn = $('#btnStartLive');
  if (!btn || btn.disabled) return;
  const deviceVal = ($('#liveDevice') && $('#liveDevice').value) || '';
  const payload = {
    title: (($('#liveTitleInput') && $('#liveTitleInput').value) || '').trim(),
    language: ($('#liveLanguage') && $('#liveLanguage').value) || state.settings.language,
    device: deviceVal === '' ? null : Number(deviceVal),
    model: state.settings.live_model,
  };
  btn.disabled = true;
  btn.innerHTML = `${icon('loader', 'spin')} Avvio del microfono…`;
  showLiveError(null);
  try {
    const resp = await apiJSON('/live/start', 'POST', payload);
    state.live = { ...resp, segments: resp.segments || [] };
    state.liveError = null;
    storeLiveId(state.live.id);
    updateNavLive();
    startLivePolling();
    if (state.route.name === 'live') renderCurrentView();
  } catch (e) {
    showLiveError(e.message);
    toast(e.message, 'error');
    btn.disabled = false;
    btn.innerHTML = `${icon('mic')} Inizia a registrare`;
  }
}

async function renderLiveView(seq) {
  try { await refreshMeta(); } catch (e) { /* uso i dati già disponibili */ }
  if (seq !== routeSeq) return;
  if (state.live && ['recording', 'paused', 'stopping'].includes(state.live.status)) {
    renderLiveRecording();
    return;
  }
  view.innerHTML = liveIdleHTML();
  wireLiveIdle();
  document.title = 'Dal vivo · Sbobina';
}

function renderLiveRecording() {
  const lv = state.live;
  if (!lv) return;
  view.innerHTML = `<div class="live-view recording-view" id="recordingView">
    <div class="rec-head">
      <div>
        <div class="eyebrow">Registrazione dal vivo</div>
        <h1 class="display" id="liveTitle">${esc(lv.title)}</h1>
      </div>
      <span class="status-pill recording" id="liveStatusPill"><span class="dot"></span><span id="liveStatusText">In registrazione</span></span>
    </div>
    <div class="live-schema-card" id="liveSchemaCard">
      <div class="live-schema-head"><span class="eyebrow no-rule">Schema vivo</span><span class="live-schema-note">titoli e definizioni, mentre la lezione cresce</span></div>
      <div class="live-schema-body" id="liveSchemaBody"><div class="live-schema-empty">In attesa delle prime frasi…</div></div>
    </div>
    <div class="rec-grid">
      <div class="rec-stage">
        <div class="eyebrow">Dal vivo</div>
        <div class="rec-timer" id="liveTimer">${fmtTimer(lv.elapsed || 0)}</div>
        <div class="rec-model">Modello <strong>${esc(modelLabel(lv.model))}</strong> · ${esc(langName(lv.detected_language || lv.language))}${lv.audio_device_name ? ' · ' + esc(lv.audio_device_name) : ''}</div>
        <div class="live-bars" id="liveBars" aria-hidden="true">${'<span></span>'.repeat(56)}</div>
        <div class="rec-controls">
          <button class="btn btn-lg rec-btn-ghost" id="btnLivePause" type="button">${icon('pause')} Pausa</button>
          <button class="btn btn-lg rec-stop" id="btnLiveStop" type="button">${icon('stop')} Termina e salva</button>
        </div>
        <div class="rec-stage-status" id="liveStageStatus"><span class="pulse"></span><span>In ascolto…</span></div>
        <div class="rec-foot">${icon('lock')}<span>L'audio e il testo restano sul tuo computer. Alla fine potrai riascoltare ogni frase.</span></div>
      </div>
      <div class="rec-transcript-card">
        <div class="rec-transcript-head">
          <span class="eyebrow no-rule">Sbobina in diretta</span>
          <span class="tt-count" id="liveCount"></span>
        </div>
        <div class="live-transcript-scroll" id="liveTranscriptScroll">
          <div class="transcript" id="liveTranscript"></div>
        </div>
      </div>
    </div>
  </div>`;
  liveViewState = { signature: null };
  if (liveSchemaState.timer) clearTimeout(liveSchemaState.timer);
  liveSchemaState = { timer: null, signature: null, fetched: null, lastFetch: 0 };
  wireLiveRecording();
  updateLiveView();
  document.title = 'Dal vivo · Sbobina';
}

function wireLiveRecording() {
  const pauseBtn = $('#btnLivePause');
  if (pauseBtn) pauseBtn.addEventListener('click', async () => {
    const lv = state.live;
    if (!lv) return;
    const action = lv.status === 'paused' ? 'resume' : 'pause';
    try {
      const res = await api(`/live/${encodeURIComponent(lv.id)}/${action}`, { method: 'POST' });
      applyLiveScalars(lv, res);
      updateLiveView();
    } catch (e) { toast(e.message, 'error'); }
  });
  const stopBtn = $('#btnLiveStop');
  if (stopBtn) stopBtn.addEventListener('click', async () => {
    const lv = state.live;
    if (!lv) return;
    try {
      const res = await api(`/live/${encodeURIComponent(lv.id)}/stop`, { method: 'POST' });
      applyLiveScalars(lv, res);
      updateLiveView();
    } catch (e) { toast(e.message, 'error'); }
  });
}

function liveSchemaHTML(schema) {
  const topics = Array.isArray(schema && schema.topics) ? schema.topics : [];
  const defs = Array.isArray(schema && schema.definitions) ? schema.definitions : [];
  if (!topics.length && !defs.length) {
    return `<div class="live-schema-empty">${icon('info', 'xs')} Lo schema compare man mano che la lezione prende forma: qui vedrai i titoli e le definizioni.</div>`;
  }
  return `<div class="live-schema-cols">
    <div class="live-schema-col"><h3 class="live-schema-label">Titoli e passaggi <span>${topics.length}</span></h3>
      ${topics.length ? `<ul class="live-topic-list">${topics.map((t) => `<li class="live-topic"><span class="live-time">${esc(t.timestamp || '')}</span><span>${esc(t.text || '')}</span></li>`).join('')}</ul>` : '<p class="live-schema-none">Nessun titolo riconosciuto finora.</p>'}
    </div>
    <div class="live-schema-col"><h3 class="live-schema-label">Definizioni <span>${defs.length}</span></h3>
      ${defs.length ? `<ul class="live-def-list">${defs.map((d) => `<li class="live-def"><div><span class="live-time">${esc(d.timestamp || '')}</span> <b>${esc(d.term || '')}</b></div><p>${esc(d.definition || '')}</p></li>`).join('')}</ul>` : '<p class="live-schema-none">Ancora nessuna definizione riconosciuta.</p>'}
    </div>
  </div>`;
}

function renderLiveSchema(schema) {
  const body = $('#liveSchemaBody');
  if (body) body.innerHTML = liveSchemaHTML(schema || {});
}

function scheduleLiveSchemaUpdate(lv, sig) {
  if (!liveSchemaState || !lv || state.route.name !== 'live') return;
  liveSchemaState.signature = sig;
  if (liveSchemaState.timer || liveSchemaState.fetched === sig) return;
  const wait = Math.max(0, 350 - (Date.now() - liveSchemaState.lastFetch));
  liveSchemaState.timer = setTimeout(async () => {
    if (!liveSchemaState) return;
    liveSchemaState.timer = null;
    liveSchemaState.lastFetch = Date.now();
    const target = state.live;
    if (!target || target.id !== lv.id || state.route.name !== 'live') return;
    try {
      const res = await api('/live/' + encodeURIComponent(lv.id) + '/schema');
      if (state.live && state.live.id === lv.id && state.route.name === 'live') renderLiveSchema(res.schema || {});
    } catch (e) { /* lo schema non deve mai fermare la registrazione */ }
    liveSchemaState.fetched = liveSchemaState.signature;
    const cur = state.live;
    if (cur && cur.id === lv.id && state.route.name === 'live') {
      const nowSig = String((cur.segments || []).length) + '|' + String(cur.interim || '') + '|' + cur.status;
      if (nowSig !== liveSchemaState.fetched) scheduleLiveSchemaUpdate(cur, nowSig);
    }
  }, wait);
}

function updateLiveView() {
  const lv = state.live;
  const timer = $('#liveTimer');
  if (!lv || !timer) return;
  timer.textContent = fmtTimer(lv.elapsed || 0);

  const pill = $('#liveStatusPill'), stTx = $('#liveStatusText');
  if (pill) {
    pill.classList.remove('recording', 'paused', 'stopping');
    pill.classList.add(lv.status === 'recording' ? 'recording' : lv.status === 'paused' ? 'paused' : 'stopping');
  }
  if (stTx) stTx.textContent = lv.status === 'recording' ? 'In registrazione' : lv.status === 'paused' ? 'In pausa' : 'Sto chiudendo…';

  const pauseBtn = $('#btnLivePause');
  if (pauseBtn) {
    pauseBtn.disabled = lv.status === 'stopping';
    pauseBtn.innerHTML = lv.status === 'paused' ? `${icon('play')} Riprendi` : `${icon('pause')} Pausa`;
  }
  const stopBtn = $('#btnLiveStop');
  if (stopBtn) stopBtn.disabled = lv.status === 'stopping';

  const bars = $('#liveBars');
  if (bars) {
    bars.classList.toggle('is-paused', lv.status !== 'recording');
    const els = bars.children, n = els.length, levels = lv.levels || [];
    for (let i = 0; i < n; i++) {
      let v = 0;
      if (levels.length) {
        const a = Math.floor((i * levels.length) / n);
        const b = Math.max(a + 1, Math.floor(((i + 1) * levels.length) / n));
        for (let j = a; j < b && j < levels.length; j++) v = Math.max(v, Number(levels[j]) || 0);
      }
      if (lv.status !== 'recording') v = 0.015;
      const h = Math.max(6, Math.min(100, 6 + Math.pow(v, 0.8) * 94));
      els[i].style.height = h + '%';
    }
  }

  const statusEl = $('#liveStageStatus');
  if (statusEl) {
    let text = 'In ascolto…';
    if (lv.status === 'stopping') text = 'Sto chiudendo la sbobina…';
    else if (lv.loading_model) text = 'Carico il modello…';
    else if (lv.status === 'paused') text = 'In pausa';
    else if (lv.interim) text = 'Sto trascrivendo…';
    statusEl.innerHTML = `<span class="pulse"></span><span>${esc(text)}</span>`;
  }

  const body = $('#liveTranscript');
  if (!body) return;
  const segs = lv.segments || [];
  const countEl = $('#liveCount');
  if (countEl) countEl.textContent = segs.length ? segsesCount(segs, lv.word_count || 0) : '';
  const sig = String(segs.length) + '|' + String(lv.interim || '') + '|' + lv.status;
  scheduleLiveSchemaUpdate(lv, sig);
  if (liveViewState && liveViewState.signature === sig) return;

  const scroller = $('#liveTranscriptScroll');
  let nearBottom = true;
  if (scroller) nearBottom = (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight) < 140;

  let html = '';
  if (!segs.length && !lv.interim && lv.status !== 'stopping') {
    html += `<div class="live-transcript-empty">${icon('mic')}<div><strong>Inizia a parlare.</strong><br>La tua sbobina comparirà qui, frase dopo frase.</div></div>`;
  }
  if (segs.length) html += segs.map(segHTML).join('');
  if (lv.status !== 'stopping') {
    const interimHtml = lv.interim
      ? `${esc(lv.interim)}<span class="interim-caret"></span>`
      : (lv.loading_model ? `<span class="interim-waiting">Carico il modello…</span>` : `<span class="interim-waiting">In ascolto…</span>`);
    html += `<div class="live-interim"><span class="interim-label">Anteprima</span><div class="interim-text">${interimHtml}</div></div>`;
  }
  body.innerHTML = html;
  if (liveViewState) liveViewState.signature = sig;
  if (scroller && nearBottom) scroller.scrollTop = scroller.scrollHeight;
}

function startLivePolling() {
  clearTimeout(livePollTimer);
  const token = ++livePollToken;
  const step = async () => {
    if (token !== livePollToken) return;
    const lv = state.live;
    if (!lv) return;
    let upd;
    try {
      upd = await api(`/live/${encodeURIComponent(lv.id)}?from=${(lv.segments || []).length}`);
    } catch (err) {
      if (token !== livePollToken) return;
      livePollTimer = setTimeout(step, 900);
      return;
    }
    if (token !== livePollToken) return;
    const cur = state.live;
    if (!cur || cur.id !== upd.id) return;
    if (upd.segments && upd.segments.length) cur.segments.push(...upd.segments);
    applyLiveScalars(cur, upd);
    updateNavLive();
    if (state.route.name === 'live') updateLiveView();

    if (cur.status === 'done') {
      livePollToken++;
      clearTimeout(livePollTimer);
      const sid = cur.session_id;
      storeLiveId(null);
      state.live = null;
      updateNavLive();
      refreshSessions().catch(() => {});
      if (state.route.name === 'live') {
        toast('Sbobina salvata nella libreria', 'success', { timeout: 2600 });
        location.hash = '#/session/' + encodeURIComponent(sid);
      } else {
        toast('Registrazione completata: la sbobina è pronta', 'success', {
          timeout: 7500,
          action: { label: 'Apri', onClick: () => { location.hash = '#/session/' + encodeURIComponent(sid); } },
        });
      }
      return;
    }
    if (cur.status === 'error') {
      livePollToken++;
      clearTimeout(livePollTimer);
      const msg = cur.error || 'Errore durante la registrazione.';
      storeLiveId(null);
      state.live = null;
      state.liveError = msg;
      updateNavLive();
      toast(msg, 'error');
      if (state.route.name === 'live') onRoute();
      return;
    }
    livePollTimer = setTimeout(step, 280);
  };
  step();
}

async function tryResumeLive() {
  const id = liveStoredId();
  if (!id) return;
  try {
    const st = await api('/live/' + encodeURIComponent(id));
    if (['recording', 'paused', 'stopping'].includes(st.status)) {
      state.live = { ...st, segments: st.segments || [] };
      startLivePolling();
      const r = parseHash();
      if (r.name === 'new' && (!location.hash || location.hash === '#/' || location.hash === '#/new')) location.hash = '#/live';
    } else {
      storeLiveId(null);
    }
  } catch (e) { storeLiveId(null); }
}

/* --------------------------------------------------------------------------
   IMPOSTAZIONI
   -------------------------------------------------------------------------- */
function toggleRowHTML(key, label, help, on) {
  return `<div class="setting-row">
    <div><p class="setting-label">${label}</p><p class="setting-help">${help}</p></div>
    <div class="setting-control" style="display:flex;justify-content:flex-end">
      <button class="switch ${on ? 'is-on' : ''}" type="button" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-toggle-setting="${key}"></button>
    </div>
  </div>`;
}

function modelRowHTML(m) {
  const used = [];
  if (state.settings.file_model === m.id) used.push('File');
  if (state.settings.live_model === m.id) used.push('Live');
  return `<div class="model-row ${used.length ? 'is-used' : ''}">
    <div class="model-main">
      <div class="model-name-line">
        <span class="model-name">${esc(m.name)}</span>
        ${state.meta?.hardware?.recommended?.file_model === m.id ? '<span class="badge badge-accent">Consigliato per i file</span>' : ''}
        ${state.meta?.hardware?.recommended?.live_model === m.id ? '<span class="badge">Consigliato per il live</span>' : ''}
        ${used.map((u) => `<span class="badge badge-green">In uso · ${u}</span>`).join('')}
      </div>
      <p class="model-desc">${esc(m.description || '')}</p>
      <div class="model-tags"><span class="mtag">${esc(m.speed)}</span><span class="mtag">Qualità ${esc(m.quality)}</span><span class="mtag">${esc(m.size)}</span></div>
    </div>
    <div class="model-side">${downloadSideHTML(m)}</div>
  </div>`;
}

function downloadSideHTML(m) {
  if (m.available) return `<span class="avail ok">✓ Disponibile</span>`;
  const st = (state.meta?.downloads || {})[m.id];
  if (st && st.status === 'downloading') {
    const pct = Math.round((Number(st.progress) || 0) * 100);
    return `<span class="dl-state" data-dl-label="${m.id}">Download… ${pct}%</span><div class="dl-progress"><span data-dl-bar="${m.id}" style="width:${pct}%"></span></div>`;
  }
  if (st && st.status === 'error') return `<span class="avail missing">Download non riuscito</span><button class="btn btn-soft btn-sm dl-btn" type="button" data-download="${m.id}">Riprova</button>`;
  return `<span class="avail missing">Non scaricato</span><button class="btn btn-soft btn-sm dl-btn" type="button" data-download="${m.id}">Scarica · ${esc(m.size)}</button>`;
}

function hardwareHTML(hw) {
  if (!hw) return '';
  const rec = hw.recommended || {};
  const gpuName = (hw.gpus && hw.gpus.length)
    ? hw.gpus.map((g) => g.name + (g.vram_mb ? ` (${Math.round((g.vram_mb / 1024) * 10) / 10} GB)` : '')).join(', ')
    : 'Nessuna GPU rilevata';
  const cores = hw.physical_cores ? `${hw.physical_cores} core / ${hw.threads} thread` : `${hw.threads} thread`;
  const ghz = hw.freq_mhz ? ` · ${(hw.freq_mhz / 1000).toFixed(1).replace('.', ',')} GHz` : '';
  const num = (x) => String(x).replace('.', ',');
  return `<section class="settings-section hw-section" id="hwSection">
    <div class="ss-head"><div class="eyebrow no-rule">Controllo del PC</div><h2 class="ss-title">Quello che il tuo computer può fare</h2><p class="ss-desc">Sbobina ha controllato CPU, memoria, GPU e disco all'avvio e ha scelto i modelli più adatti. Puoi rifare il controllo quando vuoi.</p></div>
    <div class="hw-grid">
      <div class="hw-card"><span class="hw-label">${icon('cpu', 'xs')} Processore</span><strong>${esc(hw.cpu_name || 'CPU')}</strong><span>${esc(cores)}${esc(ghz)}</span></div>
      <div class="hw-card"><span class="hw-label">${icon('memory', 'xs')} Memoria</span><strong>${num(hw.ram_total_gb)} GB</strong><span>${num(hw.ram_available_gb)} GB liberi ora</span></div>
      <div class="hw-card"><span class="hw-label">${icon('monitor', 'xs')} Scheda video</span><strong>${esc(gpuName)}</strong><span>${hw.gpu_usable ? 'Usata per la trascrizione' : 'Non usata: trascrizione su CPU'}</span></div>
      <div class="hw-card"><span class="hw-label">${icon('hardDrive', 'xs')} Spazio libero</span><strong>${num(hw.disk_free_gb)} GB</strong><span>su ${num(hw.disk_total_gb)} GB</span></div>
    </div>
    <div class="hw-rec"><span class="hw-rec-badge">Consigliati per questo PC: ${esc(modelLabel(rec.file_model))} per i file · ${esc(modelLabel(rec.live_model))} per il live</span><span class="hw-why">${esc(rec.why || '')}</span></div>
    <p class="hw-note">${esc(hw.gpu_note || '')} Accelerazione attiva: ${esc(hw.acceleration || 'CPU')}.</p>
    <button class="btn btn-soft btn-sm" id="btnHwRefresh" type="button">${icon('refresh', 'sm')} Ricontrolla il PC</button>
  </section>`;
}

function modelPickerHTML(models, current) {
  const picks = [
    { id: 'base', title: 'Veloce', desc: 'circa 4–7× tempo reale · per bozze rapide' },
    { id: 'small', title: 'Bilanciato', desc: 'circa 2× tempo reale · qualità e tempi equilibrati' },
    { id: 'medium', title: 'Qualità', desc: 'circa 0,85× tempo reale · più preciso, più lento' },
  ];
  const byId = Object.fromEntries((models || []).map((m) => [m.id, m]));
  return `<div class="model-pick" id="modelPick" role="group" aria-label="Scegli il modello per i file: veloce o più accurato">
    ${picks.map((p) => {
      const mm = byId[p.id];
      if (!mm) return '';
      const active = current === p.id;
      return `<button type="button" class="model-pick-btn ${active ? 'is-active' : ''}" data-file-model-pick="${p.id}" aria-pressed="${active ? 'true' : 'false'}"${mm.available ? '' : ' data-needs-download="1"'}>
        <span class="mp-title">${esc(p.title)}</span>
        <span class="mp-name">${esc(mm.name)}</span>
        <span class="mp-desc">${esc(p.desc)}</span>
        <span class="mp-state">${mm.available ? 'Disponibile' : 'Da scaricare'}</span>
      </button>`;
    }).join('')}
  </div>`;
}

function settingsHTML() {
  const s = state.settings || {};
  const m = state.meta || {};
  const st = m.stats || state.stats || { count: 0, total_duration: 0, total_bytes: 0 };
  const models = m.models || [];
  const devices = m.devices || [];
  return `<div class="settings-view">
    <div class="eyebrow">Preferenze</div>
    <h1 class="display">Fai spazio al tuo<br><em>modo di studiare.</em></h1>
    <p class="hero-sub">Sbobina è tua: scegli come trascrivere, ascoltare e conservare le sbobine. Tutto resta su questo computer.</p>
    ${hardwareHTML(m.hardware)}

    <section class="settings-section">
      <div class="ss-head"><h2 class="ss-title">Modelli di trascrizione</h2><p class="ss-desc">Girano sul processore del tuo computer, senza connessione. I modelli più grandi sono più precisi ma richiedono più tempo.</p></div>
      ${modelPickerHTML(models, s.file_model)}
      <div class="setting-grid-2">
        <label class="field"><span>Modello per i file</span><select class="select" id="setFileModel">${modelOptions(s.file_model)}</select></label>
        <label class="field"><span>Modello per il live</span><select class="select" id="setLiveModel">${modelOptions(s.live_model)}</select></label>
      </div>
      <div class="model-list">${models.map(modelRowHTML).join('')}</div>
    </section>

    <section class="settings-section">
      <div class="ss-head"><h2 class="ss-title">Lingua e contesto</h2><p class="ss-desc">Aiuta il modello a capire subito di cosa si parla: lingua della lezione e parole che non devono sfuggire.</p></div>
      <div class="setting-row">
        <div><p class="setting-label">Lingua della lezione</p><p class="setting-help">Per ora Sbobina trascrive solo in italiano. Altre lingue potranno arrivare in futuro.</p></div>
        <div class="setting-control"><select class="select" id="setLanguage">${languageOptions(s.language)}</select></div>
      </div>
      <div class="setting-row">
        <div><p class="setting-label">Parole e nomi che contano</p><p class="setting-help">Nomi di persona, sigle, termini tecnici. Whisper li userà come indizio per scriverli correttamente.</p></div>
        <div class="setting-control"><textarea class="input" id="setPrompt" rows="3" maxlength="2000" placeholder="Es. Prof.ssa Bianchi, ATP, NADPH, ciclo di Krebs…">${esc(s.initial_prompt || '')}</textarea></div>
      </div>
    </section>

    <section class="settings-section">
      <div class="ss-head"><h2 class="ss-title">Ascolto e trascrizione</h2><p class="ss-desc">Piccoli interruttori per adattare il comportamento al tuo modo di studiare.</p></div>
      ${toggleRowHTML('vad_filter', 'Salta i silenzi nei file', 'Rimuove i lunghi silenzi prima della trascrizione: più veloce e meno errori nei passaggi vuoti.', !!s.vad_filter)}
      <div class="setting-row">
        <div><p class="setting-label">Migliora l'audio dei file</p><p class="setting-help">Tutti i profili attivi riducono il rumore di fondo e alzano il parlato. «Bilanciato» è il predefinito; «Leggero» attenua meno il rumore, «Forte» lo riduce di più. Possono cambiare qualche parola nella trascrizione: ascolta e verifica.</p></div>
        <div class="setting-control"><select class="select" id="setAudioEnhance" aria-label="Miglioramento audio">
          ${['off', 'light', 'balanced', 'strong'].map((v) => `<option value="${v}" ${(s.audio_enhance || 'balanced') === v ? 'selected' : ''}>${AUDIO_ENHANCE_LABELS[v]}</option>`).join('')}
        </select></div>
      </div>
      ${toggleRowHTML('live_interim', 'Anteprima dal vivo', 'Mentre parli mostra una trascrizione provvisoria, poi sostituita dalla versione definitiva.', !!s.live_interim)}
      ${toggleRowHTML('auto_scroll', 'Segui la lettura', 'Durante la riproduzione la sbobina scorre da sola sulla frase in ascolto.', !!s.auto_scroll)}
    </section>

    <section class="settings-section">
      <div class="ss-head"><h2 class="ss-title">Microfono</h2><p class="ss-desc">Il dispositivo usato per le registrazioni dal vivo.</p></div>
      <div class="setting-row no-line">
        <div><p class="setting-label">Microfono predefinito</p><p class="setting-help">${devices.length ? 'Puoi scegliere un altro dispositivo anche prima di avviare una registrazione.' : (m.devices_error ? 'Non riesco a leggere i dispositivi audio: ' + esc(m.devices_error) : 'Nessun microfono rilevato. Collega un microfono e riavvia Sbobina.')}</p></div>
        <div class="setting-control"><select class="select" id="setDevice">${deviceOptions(s.audio_device == null ? '' : s.audio_device)}</select></div>
      </div>
    </section>

    <section class="settings-section">
      <div class="ss-head"><h2 class="ss-title">Aspetto</h2></div>
      <div class="setting-row no-line">
        <div><p class="setting-label">Tema</p><p class="setting-help">Chiaro, scuro, oppure come il sistema.</p></div>
        <div class="setting-control"><div class="segmented" id="themeSeg">
          <button class="seg-btn ${s.theme === 'light' ? 'is-active' : ''}" type="button" data-theme-value="light">${icon('sun')} Chiaro</button>
          <button class="seg-btn ${s.theme === 'dark' ? 'is-active' : ''}" type="button" data-theme-value="dark">${icon('moon')} Scuro</button>
          <button class="seg-btn ${s.theme === 'system' ? 'is-active' : ''}" type="button" data-theme-value="system">${icon('monitor')} Sistema</button>
        </div></div>
      </div>
    </section>

    <section class="settings-section">
      <div class="ss-head"><h2 class="ss-title">I tuoi dati</h2><p class="ss-desc">Le sbobine e le loro registrazioni sono cartelle nella cartella dati di Sbobina. Niente cloud, niente account.</p></div>
      <div class="stat-grid">
        <div class="stat"><b>${st.count || 0}</b><span>sbobine salvate</span></div>
        <div class="stat"><b>${fmtDuration(st.total_duration || 0)}</b><span>di ascolto</span></div>
        <div class="stat"><b>${fmtBytes(st.total_bytes || 0)}</b><span>di audio sul disco</span></div>
      </div>
      <div class="setting-row">
        <div style="min-width:0"><p class="setting-label">Cartella dati</p><div class="data-path">${esc(m.data_dir || '')}</div></div>
        <div class="setting-control"><button class="btn btn-soft" id="btnOpenData" type="button">${icon('folder', 'sm')} Apri cartella</button></div>
      </div>
    </section>

    <section class="settings-section">
      <div class="ss-head"><h2 class="ss-title">Informazioni</h2></div>
      <div class="about-lines">
        <div><b>Sbobina ${esc(m.version || '1.0.0')}</b> · sbobbinatrice locale per Windows.</div>
        <div>Motore di trascrizione: faster-whisper (modelli Whisper) su CPU, in locale.</div>
        <div>Decodifica audio/video: FFmpeg tramite PyAV. Finestra applicazione: Microsoft Edge o Chrome.</div>
        <div>Nessuna connessione a Internet è richiesta per trascrivere: i modelli disponibili sono già sul tuo computer.</div>
      </div>
    </section>
    <p class="settings-footnote">Fatto per studiare meglio. Tutto sul tuo PC.</p>
  </div>`;
}

let dlWatch = null;
let dlWatchOwners = new Set();
const dlNotified = new Set();

function ensureDownloadWatcher() {
  if (dlWatch) return;
  const iv = setInterval(async () => {
    try {
      const r = await api('/models');
      if (state.meta) { state.meta.models = r.models; state.meta.downloads = r.downloads || {}; }
      const ds = state.meta?.downloads || {};
      for (const [name, d] of Object.entries(ds)) {
        if (d.status === 'downloading') {
          const pct = Math.round((Number(d.progress) || 0) * 100);
          const label = document.querySelector(`[data-dl-label="${name}"]`);
          const bar = document.querySelector(`[data-dl-bar="${name}"]`);
          if (label) label.textContent = `Download… ${pct}%`;
          if (bar) bar.style.width = pct + '%';
        }
      }
      const still = Object.values(ds).some((d) => d.status === 'downloading');
      if (!still) {
        clearInterval(iv); dlWatchOwners.delete(iv); if (dlWatch === iv) dlWatch = null;
        for (const [name, d] of Object.entries(ds)) {
          if (d.status === 'done' && !dlNotified.has(name)) { dlNotified.add(name); toast(`Modello ${modelLabel(name)} pronto`, 'success', { timeout: 3000 }); }
          if (d.status === 'error') toast(`Download di ${modelLabel(name)} non riuscito: ${d.error || 'errore'}`, 'error');
        }
        await refreshMeta().catch(() => {});
        if (state.route.name === 'settings') onRoute();
      }
    } catch (e) { /* riprova al prossimo giro */ }
  }, 1000);
  dlWatch = iv; dlWatchOwners.add(iv);
  onCleanup(() => {
    if (dlWatchOwners.has(iv)) { clearInterval(iv); dlWatchOwners.delete(iv); if (dlWatch === iv) dlWatch = null; }
  });
}

async function renderSettingsView(seq) {
  try { await refreshMeta(); } catch (e) { /* uso la cache */ }
  if (seq !== routeSeq) return;
  view.innerHTML = settingsHTML();
  wireSettings();
  document.title = 'Impostazioni · Sbobina';
  const ds = state.meta?.downloads || {};
  if (Object.values(ds).some((d) => d.status === 'downloading')) ensureDownloadWatcher();
}

function wireSettings() {
  const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };

  $$('#modelPick [data-file-model-pick]').forEach((btn) => btn.addEventListener('click', async () => {
    const id = btn.dataset.fileModelPick;
    const mod = (state.meta?.models || []).find((x) => x.id === id);
    if (mod && !mod.available) {
      toast(`Il modello ${mod.name} non è ancora disponibile: scaricalo dalla lista qui sotto.`, 'info');
      return;
    }
    if (state.settings.file_model === id) return;
    try {
      await patchSettings({ file_model: id });
      await refreshMeta().catch(() => {});
      onRoute();
    } catch (e) { /* toast già mostrato */ }
  }));
  on('#setFileModel', 'change', async (e) => {
    const v = e.target.value;
    try { await patchSettings({ file_model: v }); } catch (err) { /* toast già mostrato */ }
    await refreshMeta().catch(() => {});
    if (state.route.name === 'settings') onRoute();
  });
  on('#setLiveModel', 'change', async (e) => {
    const v = e.target.value;
    try { await patchSettings({ live_model: v }); } catch (err) { /* toast già mostrato */ }
    await refreshMeta().catch(() => {});
    if (state.route.name === 'settings') onRoute();
  });
  on('#setLanguage', 'change', async (e) => {
    try { await patchSettings({ language: e.target.value }); }
    catch (err) { e.target.value = state.settings.language; }
  });
  on('#setAudioEnhance', 'change', async (e) => {
    try { await patchSettings({ audio_enhance: e.target.value }); }
    catch (err) { e.target.value = state.settings.audio_enhance || 'balanced'; }
  });

  const prompt = $('#setPrompt');
  if (prompt) {
    let saved = state.settings.initial_prompt || '';
    prompt.addEventListener('input', () => { state.settings.initial_prompt = prompt.value; });
    prompt.addEventListener('change', async () => {
      const v = prompt.value.trim();
      if (v === saved) return;
      try {
        await patchSettings({ initial_prompt: v });
        saved = state.settings.initial_prompt || '';
        toast('Contesto salvato', 'success', { timeout: 1500 });
      } catch (err) { /* noop */ }
    });
  }

  $$('[data-toggle-setting]', view).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.toggleSetting;
      const val = !state.settings[key];
      try {
        await patchSettings({ [key]: val });
        btn.classList.toggle('is-on', val);
        btn.setAttribute('aria-checked', val ? 'true' : 'false');
      } catch (err) { /* stato ripristinato da patchSettings */ }
    });
  });

  $$('#themeSeg .seg-btn', view).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const v = btn.dataset.themeValue;
      if (v === state.settings.theme) return;
      try {
        await patchSettings({ theme: v });
        $$('#themeSeg .seg-btn', view).forEach((b) => b.classList.toggle('is-active', b.dataset.themeValue === v));
      } catch (err) { /* noop */ }
    });
  });

  on('#setDevice', 'change', async (e) => {
    const v = e.target.value;
    try { await patchSettings({ audio_device: v === '' ? null : Number(v) }); }
    catch (err) { e.target.value = state.settings.audio_device == null ? '' : String(state.settings.audio_device); }
  });

  on('#btnOpenData', 'click', async () => {
    try { await api('/system/open-data-folder', { method: 'POST' }); }
    catch (e) { toast(e.message, 'error'); }
  });

  on('#btnHwRefresh', 'click', async () => {
    const b = $('#btnHwRefresh');
    if (b) { b.disabled = true; b.textContent = 'Controllo in corso…'; }
    try {
      const hw = await api('/hardware/refresh', { method: 'POST' });
      if (state.meta) state.meta.hardware = hw;
      toast('Controllo del PC aggiornato', 'success', { timeout: 1800 });
    } catch (e) { toast(e.message, 'error'); }
    if (state.route.name === 'settings') onRoute();
  });

  $$('[data-download]', view).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const name = btn.dataset.download;
      btn.disabled = true;
      btn.textContent = 'Avvio…';
      try {
        const r = await api(`/models/${name}/download`, { method: 'POST' });
        if (!state.meta.downloads) state.meta.downloads = {};
        state.meta.downloads[name] = r.download || { status: 'downloading', progress: 0 };
        ensureDownloadWatcher();
        if (state.route.name === 'settings') onRoute();
      } catch (e) {
        toast(e.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Riprova';
      }
    });
  });
}

/* --------------------------------------------------------------------------
   Avvio
   -------------------------------------------------------------------------- */
function hydrateStaticIcons() {
  $$('[data-ic]').forEach((el) => { el.innerHTML = icon(el.dataset.ic); });
}

function bindGlobal() {
  const fi = document.getElementById('fileInput');
  if (fi) fi.addEventListener('change', () => {
    const files = Array.from(fi.files || []);
    fi.value = '';
    if (files.length) queueFiles(files);
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  const tt = document.getElementById('themeToggle');
  if (tt) tt.addEventListener('click', async () => {
    const next = resolvedTheme() === 'light' ? 'dark' : 'light';
    try {
      await patchSettings({ theme: next });
      if (state.route.name === 'settings') onRoute();
    } catch (e) { /* noop */ }
  });

  const sj = document.getElementById('sidebarJob');
  if (sj) {
    const go = () => {
      const main = document.getElementById('main');
      if (state.route.name === 'new') { if (main) main.scrollTop = 0; }
      else location.hash = '#/new';
    };
    sj.addEventListener('click', go);
    sj.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  }

  window.addEventListener('hashchange', onRoute);
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (state.settings.theme === 'system') applyTheme();
    });
  } catch (e) { /* noop */ }
}

function renderBootFatal(err) {
  view.innerHTML = `<div class="fatal">
    <div class="eyebrow" style="justify-content:center">Sbobina</div>
    <h1>Non riesco a parlare con il server locale.</h1>
    <p>${esc(err && err.message ? err.message : 'Errore sconosciuto.')}</p>
    <button class="btn btn-primary" id="btnBootRetry" type="button">Ricarica</button>
    <p style="margin-top:16px;font-size:12px">Se il problema continua, chiudi e riapri Sbobina.</p>
  </div>`;
  const b = document.getElementById('btnBootRetry');
  if (b) b.addEventListener('click', () => location.reload());
}

async function init() {
  hydrateStaticIcons();
  view.innerHTML = loadingSkeleton();
  let meta, settingsRes, sessionsRes;
  try {
    [meta, settingsRes, sessionsRes] = await Promise.all([api('/meta'), api('/settings'), api('/sessions')]);
  } catch (err) {
    console.error(err);
    renderBootFatal(err);
    return;
  }
  state.meta = meta;
  state.settings = { ...state.settings, ...(settingsRes.settings || {}) };
  state.sessions = sessionsRes.sessions || [];
  state.stats = sessionsRes.stats || meta.stats || null;
  applyTheme();
  updateNavCount();
  updateNavLive();
  bindGlobal();
  await tryResumeLive();
  await onRoute();
}

/* --------------------------------------------------------------------------
   SCHEDA SCHEMA — mappa a frecce visibile, editabile, esportabile
   -------------------------------------------------------------------------- */
function schemaFieldsHTML(m) {
  const nodes = (m.nodes || []).map((n, i) => `<details class="se-card">
      <summary><span class="se-num">${i + 1}</span><span class="se-card-title">${esc(n.title || '(riquadro senza titolo)')}</span><span class="se-card-meta">${(n.lines || []).length} righe</span></summary>
      <div class="se-fields">
        <label class="se-field"><span>Titolo del riquadro</span><input type="text" maxlength="300" data-se-node="${i}" data-se-field="title" value="${esc(n.title || '')}"></label>
        <label class="se-field"><span>Righe di testo <small>una per riga: vanno a capo automaticamente nel riquadro</small></span><textarea rows="${Math.min(9, Math.max(2, (n.lines || []).length + 1))}" data-se-node="${i}" data-se-field="lines">${esc((n.lines || []).join('\n'))}</textarea></label>
      </div>
    </details>`).join('');
  const edgeLabels = (m.edges || []).map((e, i) => e.label ? `<label class="se-field"><span>Etichetta della freccia ${i + 1}</span><input type="text" maxlength="120" data-se-edge="${i}" value="${esc(e.label)}"></label>` : '').join('');
  const texts = (m.texts || []).map((t, i) => `<label class="se-field"><span>Testo libero ${i + 1}</span><input type="text" maxlength="800" data-se-text="${i}" value="${esc(t.value || '')}"></label>`).join('');
  return `<div class="se-section">
      <h3>Intestazione</h3>
      <label class="se-field"><span>Titolo dello schema</span><input type="text" maxlength="160" data-se-top="title" value="${esc(m.title || '')}"></label>
      <label class="se-field"><span>Sottotitolo</span><input type="text" maxlength="400" data-se-top="subtitle" value="${esc(m.subtitle || '')}"></label>
      <label class="se-field"><span>Anno / occasione</span><input type="text" maxlength="60" data-se-top="year" value="${esc(m.year || '')}"></label>
    </div>
    <h3>Riquadri <small>${(m.nodes || []).length} · clicca su ciascuno per modificare titolo e testo</small></h3>
    ${nodes || '<p class="se-none">Nessun riquadro.</p>'}
    ${edgeLabels ? `<h3>Etichette delle frecce</h3><div class="se-two">${edgeLabels}</div>` : ''}
    ${texts ? `<h3>Testi liberi</h3><div class="se-two">${texts}</div>` : ''}
    <label class="se-field"><span>Nota a piè di pagina</span><textarea rows="2" maxlength="800" data-se-top="footer_text">${esc(m.footer_text || '')}</textarea></label>`;
}

function schemaViewHTML(session, schema) {
  const sid = encodeURIComponent(session.id);
  const top = `${subpageTopline(session)}${sessionTabsHTML(session, 'schema')}`;
  if (!schema || !Array.isArray(schema.nodes)) {
    return `<div class="session-view schema-view">
      ${top}
      <div class="session-title-row"><h1 class="session-title display">${esc(session.title)}</h1></div>
      <div class="schema-empty">
        <span class="schema-empty-ico">${icon('star')}</span>
        <h2>Questa sbobina non ha ancora uno schema a frecce</h2>
        <p>Gli schemi a frecce sono disponibili per le quattro lezioni di esempio. La trascrizione e il documento restano sempre disponibili.</p>
        <a class="btn btn-primary" href="#/session/${sid}">${icon('arrowLeft', 'sm')} Torna alla Trascrizione</a>
      </div>
    </div>`;
  }
  return `<div class="session-view schema-view">
    ${top}
    <div class="session-title-row"><h1 class="session-title display" id="schemaHeading">${esc(schema.title || session.title)}</h1></div>
    <p class="doc-lead">La mappa a frecce della lezione: riquadri, collegamenti e parole chiave. Puoi modificarla e salvarla; resta nella sbobina e puoi esportarla anche insieme alla trascrizione.</p>
    <div class="schema-toolbar">
      <button class="btn btn-primary" id="btnEditSchema" type="button">${icon('pencil', 'sm')} Modifica schema</button>
      <a class="btn btn-soft" id="btnSchemaSvg" href="/api/sessions/${sid}/export?fmt=svg" download title="Scarica solo lo schema in formato vettoriale">${icon('download', 'sm')} Scarica SVG</a>
      <a class="btn btn-soft" id="btnSchemaHtml" href="/api/sessions/${sid}/export?fmt=html" download title="Scarica schema, punti chiave e trascrizione in un file HTML">${icon('fileText', 'sm')} Sbobina completa (HTML)</a>
      <a class="btn btn-soft" id="btnSchemaJson" href="/api/sessions/${sid}/schema.json" download="schema.json" title="Scarica il sorgente JSON: stessa sorgente → stesso SVG, riproducibile">${icon('braces', 'sm')} Scarica sorgente JSON</a>
      <button class="btn btn-soft" id="btnSchemaImport" type="button" title="Importa un sorgente JSON di schema (anche modificato altrove)">${icon('upload', 'sm')} Importa JSON</button>
      <input id="schemaImportInput" type="file" accept=".json,application/json" hidden>
      <span class="schema-save" id="schemaSaveState"></span>
    </div>
    <div class="schema-editor" id="schemaEditor" hidden>
      <div class="se-actions">
        <button class="btn btn-primary btn-sm" id="btnSchemaSave" type="button">${icon('check', 'sm')} Salva schema</button>
        <button class="btn btn-ghost btn-sm" id="btnSchemaCancel" type="button">Annulla</button>
        <span class="schema-save" id="schemaEditState"></span>
        <span class="se-hint">I testi vengono rifluiti nei riquadri; frecce, colori e posizioni restano quelli dello schema.</span>
      </div>
      <div id="schemaEditorBody"></div>
    </div>
    <div class="schema-frame"><img id="schemaImg" src="/api/sessions/${sid}/schema.svg?t=${Date.now()}" alt="Schema a frecce: ${esc(schema.title || session.title)}"></div>
    <p class="editor-hint">Lo schema è salvato con la sessione. <b>Riproducibile:</b> il file <code>schema.json</code> è la sorgente; il server rigenera sempre l’SVG dalle stesse istruzioni. Puoi scaricarlo, modificarlo altrove e reimportarlo con «Importa JSON». «Scarica SVG» esporta solo la mappa; «Sbobina completa (HTML)» include schema, punti chiave e trascrizione. Dall’elenco «Esporta» della Trascrizione puoi fare lo stesso.</p>
  </div>`;
}

async function renderSessionSchemaView(seq, sid) {
  view.innerHTML = loadingSkeleton();
  let session, data;
  try {
    session = await api('/sessions/' + encodeURIComponent(sid));
    data = await api('/sessions/' + encodeURIComponent(sid) + '/schema');
  } catch (err) {
    if (seq === routeSeq) renderSessionMissing(err.message);
    return;
  }
  if (seq !== routeSeq) return;
  document.title = 'Schema · ' + (session.title || 'Sbobina');
  view.innerHTML = schemaViewHTML(session, data.schema);
  if (!data.schema) return;
  let model = data.schema;
  const editor = $('#schemaEditor'), editorBody = $('#schemaEditorBody');
  const editBtn = $('#btnEditSchema'), saveBtn = $('#btnSchemaSave'), cancelBtn = $('#btnSchemaCancel');
  const img = $('#schemaImg'), heading = $('#schemaHeading'), saveState = $('#schemaSaveState'), editState = $('#schemaEditState');
  const sidEnc = encodeURIComponent(session.id);

  function openSchemaEditor() {
    editorBody.innerHTML = schemaFieldsHTML(model);
    editor.hidden = false;
    editBtn.hidden = true;
    if (editState) editState.textContent = 'Modifiche non ancora salvate';
    editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const first = editorBody.querySelector('input,textarea');
    if (first) first.focus({ preventScroll: true });
  }
  function closeSchemaEditor() {
    editor.hidden = true;
    editBtn.hidden = false;
    if (editState) editState.textContent = '';
  }
  function collectSchema() {
    const m = JSON.parse(JSON.stringify(model));
    editorBody.querySelectorAll('[data-se-top]').forEach((el) => { m[el.dataset.seTop] = el.value; });
    editorBody.querySelectorAll('[data-se-node]').forEach((el) => {
      const n = m.nodes[Number(el.dataset.seNode)];
      if (!n) return;
      if (el.dataset.seField === 'title') n.title = el.value;
      else if (el.dataset.seField === 'lines') n.lines = el.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    });
    editorBody.querySelectorAll('[data-se-edge]').forEach((el) => {
      const e = m.edges[Number(el.dataset.seEdge)];
      if (e) e.label = el.value.trim();
    });
    editorBody.querySelectorAll('[data-se-text]').forEach((el) => {
      const t = m.texts[Number(el.dataset.seText)];
      if (t) t.value = el.value;
    });
    return m;
  }

  editBtn.addEventListener('click', openSchemaEditor);
  cancelBtn.addEventListener('click', () => { closeSchemaEditor(); });
  editorBody.addEventListener('input', () => { if (editState) editState.textContent = 'Modifiche non ancora salvate'; });
  saveBtn.addEventListener('click', async () => {
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    if (editState) editState.textContent = 'Salvataggio…';
    try {
      const r = await apiJSON('/sessions/' + sidEnc + '/schema', 'PUT', { schema: collectSchema() });
      model = r.schema;
      img.src = '/api/sessions/' + sidEnc + '/schema.svg?t=' + Date.now();
      img.alt = 'Schema a frecce: ' + (model.title || session.title);
      if (heading) heading.textContent = model.title || session.title;
      if (saveState) saveState.textContent = 'Salvato';
      closeSchemaEditor();
      toast('Schema salvato', 'success', { timeout: 2100 });
    } catch (e) {
      toast(e.message || 'Salvataggio non riuscito', 'error');
      if (editState) editState.textContent = 'Salvataggio non riuscito';
    } finally {
      saveBtn.disabled = false;
    }
  });

  const importBtn = $('#btnSchemaImport'), importInput = $('#schemaImportInput');
  if (importBtn && importInput) {
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const candidate = (parsed && parsed.schema) ? parsed.schema : parsed;
        if (!candidate || !Array.isArray(candidate.nodes)) throw new Error('Il file non è un sorgente di schema valido.');
        importBtn.disabled = true;
        const r = await apiJSON('/sessions/' + sidEnc + '/schema', 'PUT', { schema: candidate });
        model = r.schema;
        img.src = '/api/sessions/' + sidEnc + '/schema.svg?t=' + Date.now();
        img.alt = 'Schema a frecce: ' + (model.title || session.title);
        if (heading) heading.textContent = model.title || session.title;
        if (saveState) saveState.textContent = 'Schema importato';
        closeSchemaEditor();
        toast('Schema importato dal JSON', 'success', { timeout: 2300 });
      } catch (e) {
        toast((e && e.message) || 'Importazione non riuscita', 'error');
      } finally {
        importBtn.disabled = false;
        importInput.value = '';
      }
    });
  }
}

/* --------------------------------------------------------------------------
   CONFRONTO CON LA DISPENSA — vista, file scaricabili, condivisione
   -------------------------------------------------------------------------- */
function comparisonCardsHTML(items, kind) {
  const list = Array.isArray(items) ? items : [];
  return list.map((x, i) => {
    const num = String(i + 1).padStart(2, '0');
    if (kind === 'diff') {
      return `<article class="cmp-card cmp-diff"><span class="cmp-num">${num}</span><h3>${esc(x.tema || '')}</h3>
        <div class="cmp-tags">audio ${esc(x.timestamp || '')} · dispensa p. ${esc(x.pagina_dispensa || '')}</div>
        <p><b>Audio:</b> ${esc(x.audio || '')}</p>
        <p><b>Dispensa:</b> ${esc(x.dispensa || '')}</p>
        <p class="cmp-note"><b>Nota:</b> ${esc(x.nota || '')}</p></article>`;
    }
    if (kind === 'only') {
      return `<article class="cmp-card cmp-only"><span class="cmp-num">${num}</span><h3>${esc(x.titolo || '')}</h3>
        <div class="cmp-tags">dispensa p. ${esc(x.pagina_dispensa || '')}</div><p>${esc(x.dettaglio || '')}</p></article>`;
    }
    if (kind === 'same') {
      return `<article class="cmp-card cmp-same"><span class="cmp-num">${num}</span><h3>${esc(x.titolo || '')}</h3>
        <div class="cmp-tags">audio ${esc(x.timestamp || '')}</div><p>${esc(x.dettaglio || '')}</p></article>`;
    }
    return `<article class="cmp-card cmp-add"><span class="cmp-num">${num}</span><h3>${esc(x.titolo || '')}</h3>
      <div class="cmp-tags">audio ${esc(x.timestamp || '')} · dispensa p. ${esc(x.pagina_dispensa || '')} · fiducia ${esc(x.fiducia || '')}</div>
      <p>${esc(x.dettaglio || '')}</p></article>`;
  }).join('');
}

function comparisonViewHTML(session, cmp) {
  const sid = encodeURIComponent(session.id);
  const top = `${subpageTopline(session)}${sessionTabsHTML(session, 'confronto')}`;
  if (!cmp) {
    const hasPdf = !!(session.pdf && session.pdf.pages);
    return `<div class="session-view comparison-view">${top}
      <div class="session-title-row"><h1 class="session-title display">Confronto con la dispensa</h1></div>
      ${hasPdf ? `<p class="doc-lead">È allegato <b>${esc(session.pdf.name || 'PDF')}</b> (${Number(session.pdf.pages) || 0} pagine). Posso preparare una <b>bozza di confronto automatico</b> tra il PDF e la trascrizione: aggiunte dall’audio, argomenti solo nella dispensa, possibili differenze numeriche e conferme.</p>
        <div class="cmp-actions"><button class="btn btn-primary" id="btnCmpGenerate" type="button">${icon('sparkle', 'sm')} Genera confronto automatico</button>
        <a class="btn btn-soft" href="#/session/${sid}/pdf">${icon('fileText', 'sm')} Apri il PDF</a>
        <a class="btn btn-ghost" href="#/session/${sid}">${icon('arrowLeft', 'sm')} Torna alla Trascrizione</a></div>
        <p class="cmp-meta">Confronto lessicale locale, offline: è una bozza euristica, non una verifica umana né un modello AI. Puoi sempre usare «Esporta → Contesto per AI» per un’analisi più approfondita.</p>`
      : `<div class="schema-empty"><span class="schema-empty-ico">${icon('sparkle')}</span>
        <h2>Nessuna dispensa allegata</h2>
        <p>Carica un PDF nella scheda PDF di questa sbobina: poi potrò preparare il confronto con la trascrizione.</p>
        <a class="btn btn-primary" href="#/session/${sid}/pdf">${icon('fileText', 'sm')} Apri la scheda PDF</a>
      </div>`}
    </div>`;
  }
  const meta = cmp.meta || {};
  const nAdd = (cmp.aggiunte_audio || []).length;
  const nDiff = (cmp.differenze || []).length;
  const nOnly = (cmp.solo_dispense || []).length;
  const nSame = (cmp.conferme || []).length;
  const files = cmp.files || [];
  const hasZip = files.some((f) => f.key === 'bundle_zip');
  const hasAudio = files.some((f) => f.key === 'dispensa_audio_html');
  const hasAnnotated = files.some((f) => f.key === 'dispensa_annotata');
  const hasReport = files.some((f) => f.key === 'report_html');
  const previewFile = files.find((f) => f.key === 'dispensa_annotata') || files.find((f) => f.key === 'dispensa_originale');
  const auto = !!meta.automatico;
  const allFiles = files.map((f) => `<a class="cmp-file" href="/api/sessions/${sid}/comparison/file/${encodeURIComponent(f.key)}" download>
      <span class="cmp-file-ico">${icon(f.key === 'bundle_zip' ? 'folder' : 'fileText', 'sm')}</span>
      <span class="cmp-file-main"><strong>${esc(f.label)}</strong><span>${esc(f.description || '')}</span></span>
      <span class="cmp-file-size">${(Number(f.size || 0) / 1024).toFixed(0)} KB</span>
    </a>`).join('');
  const add = cmp.aggiunte_audio || [], diff = cmp.differenze || [], only = cmp.solo_dispense || [], same = cmp.conferme || [];
  return `<div class="session-view comparison-view">
    ${top}
    <div class="session-title-row"><h1 class="session-title display">Confronto con la dispensa</h1></div>
    <p class="doc-lead">${auto ? 'Confronto automatico locale tra la dispensa e la trascrizione: aggiunte dell’audio, possibili differenze e argomenti solo nel PDF. È una bozza euristica da verificare.' : 'La dispensa del docente messa a confronto con la trascrizione della lezione: le aggiunte dell’audio in verde, le differenze da verificare in arancio. Tutto è scaricabile e condivisibile.'}</p>
    ${auto && meta.metodo ? `<p class="cmp-meta">${esc(meta.metodo)}</p>` : ''}
    <div class="cmp-stats">
      <div class="cmp-stat cmp-stat-add"><b>${nAdd}</b><span>aggiunte dall’audio</span></div>
      <div class="cmp-stat cmp-stat-diff"><b>${nDiff}</b><span>differenze da verificare</span></div>
      <div class="cmp-stat cmp-stat-only"><b>${nOnly}</b><span>argomenti solo nella dispensa</span></div>
      <div class="cmp-stat cmp-stat-same"><b>${nSame}</b><span>conferme tra le due fonti</span></div>
    </div>
    <div class="cmp-actions">
      ${hasAnnotated ? `<a class="btn btn-primary" id="btnCmpAnnotated" href="/api/sessions/${sid}/comparison/file/dispensa_annotata" download>${icon('download', 'sm')} Scarica dispensa annotata (PDF)</a>` : ''}
      ${hasAudio ? `<a class="btn btn-soft" id="btnCmpAudio" href="/api/sessions/${sid}/comparison/file/dispensa_audio_html?inline=1" target="_blank" rel="noopener">${icon('play', 'sm')} Dispensa con audio</a>` : ''}
      ${hasAnnotated ? `<button class="btn btn-soft" id="btnCmpShare" type="button">${icon('share', 'sm')} Condividi su WhatsApp</button>` : ''}
      ${hasReport ? `<a class="btn btn-soft" id="btnCmpReport" href="/api/sessions/${sid}/comparison/file/report_html?inline=1" target="_blank" rel="noopener">${icon('fileText', 'sm')} Apri report completo</a>` : ''}
      ${hasZip ? `<a class="btn btn-soft" id="btnCmpZip" href="/api/sessions/${sid}/comparison/file/bundle_zip" download>${icon('download', 'sm')} Tutto in uno ZIP</a>` : ''}
      <span class="cmp-share-state" id="cmpShareState"></span>
    </div>
    ${hasAnnotated ? `<p class="cmp-share-help">Per WhatsApp: «Condividi su WhatsApp» apre la condivisione di sistema (se disponibile) o scarica il PDF da allegare; <a href="https://web.whatsapp.com/" target="_blank" rel="noopener">apri WhatsApp Web</a>. Il file scaricato si trova nella cartella Download.</p>` : ''}
    ${previewFile ? `<div class="cmp-preview">
      <div class="cmp-preview-head"><h2>${previewFile.key === 'dispensa_annotata' ? 'Dispensa annotata — anteprima' : 'Dispensa — anteprima'}</h2>
        <a href="/api/sessions/${sid}/comparison/file/${encodeURIComponent(previewFile.key)}?inline=1" target="_blank" rel="noopener">Apri in una nuova finestra</a></div>
      <iframe id="cmpPdf" title="${previewFile.key === 'dispensa_annotata' ? 'Dispensa annotata con aggiunte colorate' : 'Dispensa originale'}" src="/api/sessions/${sid}/comparison/file/${encodeURIComponent(previewFile.key)}?inline=1"></iframe>
    </div>` : ''}
    <p class="cmp-meta">${esc(meta.docente || '')} · ${esc(meta.data || '')} · dispensa in ${esc(meta.dispensa || 'PDF')}. La trascrizione automatica può contenere errori: le voci arancio e quelle con fiducia bassa vanno verificate con l’ascolto.</p>
    <details class="cmp-group" open><summary><span class="cmp-dot cmp-dot-add"></span> Aggiunte dall’audio <span class="cmp-badge">${nAdd}</span><small>non presenti nella dispensa</small></summary>
      <div class="cmp-cards">${comparisonCardsHTML(add, 'add')}</div></details>
    <details class="cmp-group" open><summary><span class="cmp-dot cmp-dot-diff"></span> Differenze da verificare <span class="cmp-badge">${nDiff}</span><small>stesso tema, versione diversa</small></summary>
      <div class="cmp-cards">${comparisonCardsHTML(diff, 'diff')}</div></details>
    <details class="cmp-group" open><summary><span class="cmp-dot cmp-dot-only"></span> Argomenti solo nella dispensa <span class="cmp-badge">${nOnly}</span><small>non riconosciuti nella trascrizione</small></summary>
      <div class="cmp-cards">${comparisonCardsHTML(only, 'only')}</div></details>
    <details class="cmp-group" open><summary><span class="cmp-dot cmp-dot-same"></span> Conferme <span class="cmp-badge">${nSame}</span><small>dove audio e dispensa concordano</small></summary>
      <div class="cmp-cards">${comparisonCardsHTML(same, 'same')}</div></details>
    <h2 class="cmp-files-title">Tutti i file del confronto</h2>
    <div class="cmp-files">${allFiles}</div>
  </div>`;
}

async function renderSessionComparisonView(seq, sid) {
  view.innerHTML = loadingSkeleton();
  let session, cmp;
  try {
    const [s, c] = await Promise.all([
      api('/sessions/' + encodeURIComponent(sid)),
      api('/sessions/' + encodeURIComponent(sid) + '/comparison'),
    ]);
    session = s; cmp = c.comparison;
  } catch (err) {
    if (seq === routeSeq) renderSessionMissing(err.message);
    return;
  }
  if (seq !== routeSeq) return;
  document.title = 'Confronto · ' + (session.title || 'Sbobina');
  view.innerHTML = comparisonViewHTML(session, cmp);
  const sidEnc = encodeURIComponent(session.id);
  if (!cmp) {
    const genBtn = $('#btnCmpGenerate');
    if (genBtn) genBtn.addEventListener('click', async () => {
      if (genBtn.disabled) return;
      genBtn.disabled = true;
      genBtn.textContent = 'Genero il confronto…';
      try {
        await apiJSON('/sessions/' + sidEnc + '/comparison/generate', 'POST');
        toast('Confronto automatico pronto: controlla le voci', 'success', { timeout: 2600 });
        await onRoute();
      } catch (e) {
        toast(e.message || 'Confronto non riuscito', 'error');
        genBtn.disabled = false;
        genBtn.textContent = 'Genera confronto automatico';
      }
    });
    return;
  }
  const shareBtn = $('#btnCmpShare');
  if (shareBtn) shareBtn.addEventListener('click', async () => {
    if (shareBtn.disabled) return;
    const st = $('#cmpShareState');
    shareBtn.disabled = true;
    if (st) st.textContent = 'Preparo il PDF…';
    try {
      const r = await fetch('/api/sessions/' + sidEnc + '/comparison/file/dispensa_annotata');
      if (!r.ok) throw new Error('Non riesco a leggere la dispensa annotata.');
      const blob = await r.blob();
      const name = ('Dispensa annotata - ' + (session.title || 'lezione') + '.pdf').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 140);
      const file = new File([blob], name, { type: 'application/pdf' });
      const nav = navigator;
      const canShare = !!(nav.share && nav.canShare && nav.canShare({ files: [file] }));
      if (canShare) {
        if (st) st.textContent = 'Scegli dove condividere…';
        try {
          await nav.share({ files: [file], title: 'Confronto audio-dispensa', text: 'Dispensa annotata — ' + (session.title || '') });
          if (st) st.textContent = 'Condivisione avviata.';
        } catch (e) {
          if (e && e.name === 'AbortError') { if (st) st.textContent = 'Condivisione annullata.'; }
          else throw e;
        }
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        if (st) st.textContent = 'PDF scaricato: allegalo nella chat di WhatsApp.';
        toast('Dispensa scaricata: allegala in WhatsApp', 'success', { timeout: 3800 });
      }
    } catch (e) {
      if (st) st.textContent = 'Condivisione non riuscita';
      toast((e && e.message) || 'Condivisione non riuscita', 'error');
    } finally {
      shareBtn.disabled = false;
    }
  });
}

/* --------------------------------------------------------------------------
   DOCUMENTO — editor rich text con immagini e penna
   -------------------------------------------------------------------------- */
const DOC_REF_WIDTH = 900;
const AUDIO_ENHANCE_LABELS = { off: 'Spento', light: 'Leggero', balanced: 'Bilanciato', strong: 'Forte' };
const DOC_INK_COLORS = ['#1f1c16', '#c2533b', '#d7a51c', '#2d6a4f', '#2f5fa8', '#8d3b8c'];
const PDF_INK_COLORS = ['#c2533b', '#1f1c16', '#2f5fa8', '#2d6a4f', '#8d3b8c'];

function pointSegmentDistanceSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  if (!dx && !dy) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return (px - (ax + t * dx)) ** 2 + (py - (ay + t * dy)) ** 2;
}

function polylineTouchesPoint(points, px, py, radius, scaleX = 1, scaleY = scaleX) {
  if (!Array.isArray(points) || !points.length) return false;
  const r2 = radius * radius;
  let prev = null;
  for (const point of points) {
    const x = point[0] * scaleX, y = point[1] * scaleY;
    if (!prev) {
      if ((px - x) ** 2 + (py - y) ** 2 <= r2) return true;
    } else if (pointSegmentDistanceSq(px, py, prev[0], prev[1], x, y) <= r2) {
      return true;
    }
    prev = [x, y];
  }
  return false;
}

function sanitizeRichHTML(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');
  tpl.content.querySelectorAll('script,style,iframe,object,embed,link,meta,form,base').forEach((n) => n.remove());
  const els = Array.from(tpl.content.querySelectorAll('*'));
  for (const el of els) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      else if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
    }
  }
  return tpl.innerHTML;
}

function subpageTopline(session) {
  const src = session.source || {};
  const kindHtml = src.kind === 'live'
    ? `${icon('mic', 'xs')} Registrazione dal vivo`
    : `${icon('fileAudio', 'xs')} Da file${src.ext ? ' · ' + esc(String(src.ext).toUpperCase()) : ''}`;
  return `<div class="session-topline">
    <a class="back-link" href="#/library">${icon('arrowLeft')} Libreria</a>
    <span class="session-kind">${kindHtml}</span>
  </div>`;
}

function docViewHTML(session) {
  return `<div class="session-view doc-view">
    ${subpageTopline(session)}
    ${sessionTabsHTML(session, 'doc')}
    <div class="session-title-row"><h1 class="session-title display">${esc(session.title)}</h1></div>
    <p class="doc-lead">Il documento della lezione: correggi il testo, aggiungi immagini e scrivi a mano con la penna.</p>
    <div class="editor-toolbar" id="docToolbar" role="toolbar" aria-label="Strumenti del documento">
      <div class="tb-group">
        <select id="docBlock" class="tb-select" title="Stile del paragrafo" aria-label="Stile del paragrafo">
          <option value="P">Paragrafo</option><option value="H1">Titolo 1</option><option value="H2">Titolo 2</option><option value="H3">Titolo 3</option><option value="BLOCKQUOTE">Citazione</option>
        </select>
      </div>
      <div class="tb-group">
        <button class="tb-btn tb-b" type="button" data-cmd="bold" title="Grassetto (Ctrl+B)" aria-label="Grassetto">B</button>
        <button class="tb-btn tb-i" type="button" data-cmd="italic" title="Corsivo (Ctrl+I)" aria-label="Corsivo">I</button>
        <button class="tb-btn tb-u" type="button" data-cmd="underline" title="Sottolineato (Ctrl+U)" aria-label="Sottolineato">U</button>
        <button class="tb-btn tb-s" type="button" data-cmd="strikeThrough" title="Barrato" aria-label="Barrato">S</button>
      </div>
      <div class="tb-group">
        <button class="tb-btn" type="button" data-cmd="insertUnorderedList" title="Elenco puntato">• Elenco</button>
        <button class="tb-btn" type="button" data-cmd="insertOrderedList" title="Elenco numerato">1. Elenco</button>
      </div>
      <div class="tb-group">
        <label class="tb-color" title="Colore del testo">A<input type="color" id="docForeColor" value="#231f18" aria-label="Colore del testo"></label>
        <button class="tb-btn" type="button" id="btnDocHighlight" title="Evidenzia">Evidenzia</button>
        <button class="tb-btn" type="button" data-cmd="removeFormat" title="Rimuovi la formattazione">Pulisci</button>
        <button class="tb-btn" type="button" id="btnDocDeleteSelection" title="Cancella il testo o l’immagine selezionati nel documento">${icon('trash', 'sm')} Elimina selezione</button>
      </div>
      <div class="tb-group">
        <button class="tb-btn" type="button" id="btnDocImage">${icon('image', 'sm')} Immagine</button>
      </div>
      <div class="tb-group">
        <button class="tb-btn" type="button" id="btnDocPen" aria-pressed="false">${icon('pencil', 'sm')} Penna</button>
      </div>
      <div class="tb-group tb-right"><span class="doc-save" id="docSaveState">Pronto</span></div>
    </div>
    <div class="pen-bar" id="docPenBar" hidden>
      <span class="pb-label">Inchiostro</span>
      <span class="pb-swatches">${DOC_INK_COLORS.map((c, i) => `<button class="pb-swatch ${i === 0 ? 'is-active' : ''}" type="button" data-doc-color="${c}" style="background:${c}" aria-label="Colore ${c}"></button>`).join('')}</span>
      <label class="pb-width">Spessore <input type="range" id="docPenWidth" min="1.5" max="12" step="0.5" value="3.5"></label>
      <button class="tb-btn" type="button" id="docPenEraser" aria-pressed="false" title="Gomma: passa sopra un tratto per cancellarlo">${icon('x', 'sm')} Gomma</button>
      <button class="tb-btn" type="button" id="docPenUndo">${icon('undo', 'sm')} Annulla tratto</button>
      <button class="tb-btn" type="button" id="docPenClear">Pulisci penna</button>
      <span class="pb-hint">Penna: scrivi sul foglio. Gomma: passa sopra un tratto per cancellarlo. Premi «Fine penna» per tornare al testo.</span>
    </div>
    <div class="note-sheet" id="noteSheet">
      <div class="note-content" id="noteContent" contenteditable="true" spellcheck="true"></div>
      <canvas id="noteCanvas" aria-label="Livello di scrittura a mano"></canvas>
    </div>
    <p class="editor-hint">Le modifiche si salvano da sole. Trascina un'immagine nel documento oppure usa il pulsante «Immagine».</p>
  </div>`;
}

async function renderSessionDocView(seq, sid) {
  view.innerHTML = loadingSkeleton();
  let session, notes;
  try {
    [session, notes] = await Promise.all([
      api('/sessions/' + encodeURIComponent(sid)),
      api('/sessions/' + encodeURIComponent(sid) + '/notes'),
    ]);
  } catch (err) {
    if (seq === routeSeq) renderSessionMissing(err.message);
    return;
  }
  if (seq !== routeSeq) return;
  document.title = 'Documento · ' + (session.title || 'Sbobina');
  view.innerHTML = docViewHTML(session);
  initDocEditor(session, notes);
}

function initDocEditor(session, notes) {
  const ac = new AbortController();
  onCleanup(() => ac.abort());
  const sid = session.id;
  const content = document.getElementById('noteContent');
  const sheet = document.getElementById('noteSheet');
  const canvas = document.getElementById('noteCanvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  content.innerHTML = sanitizeRichHTML(notes.html || '');
  let strokes = JSON.parse(JSON.stringify(notes.strokes || []));
  let penActive = false, penColor = DOC_INK_COLORS[0], penWidth = 3.5;
  let savedRange = null;
  let saveTimer = null, savePromise = null, queued = false, disposed = false;
  let lastHtml = content.innerHTML;
  let lastStrokes = JSON.stringify(strokes);
  const saveEl = document.getElementById('docSaveState');

  function setSaveState(text, cls) {
    if (saveEl) { saveEl.textContent = text; saveEl.className = 'doc-save' + (cls ? ' ' + cls : ''); }
  }
  function docPayload() { return { html: content.innerHTML, strokes }; }
  function isDirty() { return content.innerHTML !== lastHtml || JSON.stringify(strokes) !== lastStrokes; }
  async function saveDocNow() {
    if (disposed) return;
    if (savePromise) { queued = true; return savePromise; }
    if (!isDirty()) return;
    const payload = docPayload();
    setSaveState('Salvataggio…', 'saving');
    savePromise = (async () => {
      try {
        await apiJSON('/sessions/' + encodeURIComponent(sid) + '/notes', 'PUT', payload);
        lastHtml = payload.html;
        lastStrokes = JSON.stringify(payload.strokes);
        if (!disposed) setSaveState('Salvato ✓', 'saved');
      } catch (err) {
        if (!disposed) { setSaveState('Non salvato', 'error'); toast('Salvataggio non riuscito: ' + err.message, 'error'); }
      } finally {
        savePromise = null;
        if (queued && !disposed) { queued = false; saveDocNow(); }
      }
    })();
    return savePromise;
  }
  function scheduleSave(delay = 700) {
    if (disposed) return;
    setSaveState('Modifiche non salvate…', 'saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; saveDocNow(); }, delay);
  }
  onCleanup(() => {
    disposed = true;
    clearTimeout(saveTimer);
    if (isDirty()) {
      try {
        fetch('/api/sessions/' + encodeURIComponent(sid) + '/notes', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(docPayload()), keepalive: true,
        });
      } catch (e) { /* noop */ }
    }
  });

  /* ------ selezione e formattazione ------ */
  const blockSel = document.getElementById('docBlock');
  function syncBlockSelect() {
    if (!blockSel) return;
    try {
      const tag = String(document.queryCommandValue('formatBlock') || 'p').toLowerCase();
      const map = { h1: 'H1', h2: 'H2', h3: 'H3', blockquote: 'BLOCKQUOTE', p: 'P', div: 'P' };
      blockSel.value = map[tag] || 'P';
    } catch (e) { /* noop */ }
  }
  function rememberSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount) {
      const r = sel.getRangeAt(0);
      if (content.contains(r.commonAncestorContainer)) {
        savedRange = r.cloneRange();
      }
    }
  }
  document.addEventListener('selectionchange', rememberSelection, { signal: ac.signal });
  function restoreSelection() {
    content.focus();
    if (savedRange) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
  }
  function execDoc(cmd, value = null) {
    restoreSelection();
    try { document.execCommand(cmd, false, value); } catch (e) { /* noop */ }
    rememberSelection();
    scheduleSave();
  }
  const toolbar = document.getElementById('docToolbar');
  if (toolbar) {
    toolbar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    toolbar.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-cmd]');
      if (b) execDoc(b.dataset.cmd);
    });
  }
  if (blockSel) blockSel.addEventListener('change', () => { execDoc('formatBlock', blockSel.value.toLowerCase()); });
  const fore = document.getElementById('docForeColor');
  if (fore) fore.addEventListener('change', () => { execDoc('foreColor', fore.value); });
  const hilite = document.getElementById('btnDocHighlight');
  if (hilite) hilite.addEventListener('click', () => { execDoc('hiliteColor', '#f5d34d'); });
  const delSelection = document.getElementById('btnDocDeleteSelection');
  if (delSelection) delSelection.addEventListener('click', () => {
    if (!savedRange || savedRange.collapsed) {
      toast('Seleziona prima una scritta o un’immagine nel documento, poi premi «Elimina selezione».', 'info', { timeout: 3000 });
      return;
    }
    restoreSelection();
    try { document.execCommand('delete'); } catch (e) { /* noop */ }
    scheduleSave(60);
    rememberSelection();
  });

  /* ------ immagini ------ */
  async function insertImageFile(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) { toast('Puoi inserire solo immagini (PNG, JPG, GIF, WEBP, BMP).', 'error'); return; }
    const fd = new FormData();
    fd.append('file', file, file.name || 'immagine.png');
    try {
      const r = await fetch('/api/sessions/' + encodeURIComponent(sid) + '/assets', { method: 'POST', body: fd });
      let data = null;
      try { data = await r.json(); } catch (e) { data = null; }
      if (!r.ok) { toast((data && data.detail) || "Impossibile caricare l'immagine.", 'error'); return; }
      restoreSelection();
      // Non cancellare il testo se qualcosa era selezionato: inserisci dopo la selezione.
      const selNow = window.getSelection();
      if (selNow && selNow.rangeCount && !selNow.getRangeAt(0).collapsed) {
        const after = selNow.getRangeAt(0).cloneRange();
        after.collapse(false);
        selNow.removeAllRanges();
        selNow.addRange(after);
      }
      document.execCommand('insertHTML', false, `<img src="${esc(data.url)}" alt="${esc(file.name || 'immagine')}">`);
      scheduleSave(60);
      toast('Immagine aggiunta al documento', 'success', { timeout: 1800 });
    } catch (e) { toast("Impossibile caricare l'immagine: " + e.message, 'error'); }
  }
  const imageBtn = document.getElementById('btnDocImage');
  if (imageBtn) imageBtn.addEventListener('click', () => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/png,image/jpeg,image/gif,image/webp,image/bmp';
    inp.addEventListener('change', () => { if (inp.files && inp.files[0]) insertImageFile(inp.files[0]); });
    inp.click();
  });
  content.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
  });
  content.addEventListener('drop', (e) => {
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    e.preventDefault();
    e.stopPropagation();
    for (const f of Array.from(files)) if (f.type && f.type.startsWith('image/')) insertImageFile(f);
  });
  content.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const items = Array.from(cd.items || []);
    const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      const f = imgItem.getAsFile();
      if (f) insertImageFile(f);
      return;
    }
    const text = cd.getData('text/plain');
    if (text !== undefined && text !== null) {
      e.preventDefault();
      document.execCommand('insertText', false, text);
      scheduleSave();
    }
  });
  content.addEventListener('input', () => { scheduleSave(); requestCanvasResize(); });

  /* ------ penna (canvas sopra il documento) ------ */
  let scale = 1;
  let drawing = false, currentStroke = null, eraserActive = false;
  let resizeRaf = 0;
  function resizeDocCanvas() {
    if (disposed || !canvas || !sheet || !ctx) return;
    const rect = sheet.getBoundingClientRect();
    const w = Math.max(240, rect.width), h = Math.max(240, rect.height);
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    scale = w / DOC_REF_WIDTH;
    drawDocStrokes();
  }
  function drawDocStrokes() {
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const st of strokes) {
      if (!st || !st.points || st.points.length < 2) continue;
      ctx.beginPath();
      ctx.strokeStyle = st.color || DOC_INK_COLORS[0];
      ctx.globalAlpha = st.tool === 'highlighter' ? 0.35 : 1;
      ctx.lineWidth = Math.max(0.5, Number(st.width || 2.5) * scale);
      ctx.moveTo(st.points[0][0] * scale, st.points[0][1] * scale);
      for (let i = 1; i < st.points.length; i++) ctx.lineTo(st.points[i][0] * scale, st.points[i][1] * scale);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function requestCanvasResize() {
    if (resizeRaf || disposed) return;
    resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; resizeDocCanvas(); });
  }
  if (sheet && 'ResizeObserver' in window) {
    const ro = new ResizeObserver(() => requestCanvasResize());
    ro.observe(sheet);
    onCleanup(() => ro.disconnect());
  }
  function docPoint(e) {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width);
    return [
      Math.round(((e.clientX - r.left) / w) * DOC_REF_WIDTH * 100) / 100,
      Math.round(((e.clientY - r.top) / w) * DOC_REF_WIDTH * 100) / 100,
    ];
  }
  function eraseDocAtEvent(e) {
    const r = canvas.getBoundingClientRect();
    const scale = Math.max(0.1, r.width / DOC_REF_WIDTH);
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const before = strokes.length;
    strokes = strokes.filter((stroke) => !polylineTouchesPoint(stroke.points, px, py, 18, scale, scale));
    if (strokes.length !== before) {
      drawDocStrokes();
      scheduleSave(120);
    }
  }
  if (canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      if (!penActive) return;
      e.preventDefault();
      drawing = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      if (eraserActive) {
        currentStroke = null;
        eraseDocAtEvent(e);
        return;
      }
      currentStroke = { tool: 'pen', color: penColor, width: penWidth, points: [docPoint(e)] };
      strokes.push(currentStroke);
      drawDocStrokes();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      if (eraserActive) { eraseDocAtEvent(e); return; }
      if (!currentStroke) return;
      const p = docPoint(e);
      const last = currentStroke.points[currentStroke.points.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 1) {
        currentStroke.points.push(p);
        drawDocStrokes();
      }
    });
    const endStroke = (e) => {
      if (!drawing) return;
      drawing = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
      if (currentStroke) {
        if (currentStroke.points.length < 2) strokes.pop();
        drawDocStrokes();
        scheduleSave(60);
      }
      currentStroke = null;
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
  }
  function setDocPen(on) {
    penActive = on;
    if (!on) eraserActive = false;
    if (sheet) sheet.classList.toggle('pen-mode', on);
    if (sheet) sheet.classList.toggle('eraser-mode', on && eraserActive);
    content.setAttribute('contenteditable', on ? 'false' : 'true');
    const b = document.getElementById('btnDocPen');
    if (b) {
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = on ? `${icon('text', 'sm')} Fine penna` : `${icon('pencil', 'sm')} Penna`;
    }
    const bar = document.getElementById('docPenBar');
    if (bar) bar.hidden = !on;
    const eraserBtn = document.getElementById('docPenEraser');
    if (eraserBtn) {
      eraserBtn.classList.toggle('is-active', on && eraserActive);
      eraserBtn.setAttribute('aria-pressed', String(on && eraserActive));
    }
    if (on) { try { window.getSelection().removeAllRanges(); } catch (e) { /* noop */ } savedRange = null; requestCanvasResize(); }
    else content.focus();
  }
  const penBtn = document.getElementById('btnDocPen');
  if (penBtn) penBtn.addEventListener('click', () => setDocPen(!penActive));
  const docEraser = document.getElementById('docPenEraser');
  if (docEraser) docEraser.addEventListener('click', () => {
    eraserActive = !eraserActive;
    docEraser.classList.toggle('is-active', eraserActive);
    docEraser.setAttribute('aria-pressed', String(eraserActive));
    if (sheet) sheet.classList.toggle('eraser-mode', eraserActive);
  });
  $$('.pb-swatch', view).forEach((b) => b.addEventListener('click', () => {
    penColor = b.dataset.docColor;
    $$('.pb-swatch', view).forEach((x) => x.classList.toggle('is-active', x === b));
  }));
  const widthInput = document.getElementById('docPenWidth');
  if (widthInput) widthInput.addEventListener('input', () => { penWidth = Number(widthInput.value) || 3.5; });
  const undoBtn = document.getElementById('docPenUndo');
  if (undoBtn) undoBtn.addEventListener('click', () => { if (strokes.length) { strokes.pop(); drawDocStrokes(); scheduleSave(60); } });
  const clearBtn = document.getElementById('docPenClear');
  if (clearBtn) clearBtn.addEventListener('click', async () => {
    if (!strokes.length) return;
    const ok = await confirmModal({ title: 'Pulire la penna?', body: 'Tutti i tratti scritti a mano su questo documento verranno rimossi. Il testo non viene toccato.', confirmLabel: 'Pulisci', danger: true });
    if (ok) { strokes = []; drawDocStrokes(); scheduleSave(60); }
  });

  /* ------ salvataggi straordinari ------ */
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key || '').toLowerCase() === 's') { e.preventDefault(); clearTimeout(saveTimer); saveDocNow(); }
  }, { signal: ac.signal });
  window.addEventListener('pagehide', () => {
    if (!isDirty()) return;
    try {
      fetch('/api/sessions/' + encodeURIComponent(sid) + '/notes', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(docPayload()), keepalive: true,
      });
    } catch (e) { /* noop */ }
  }, { signal: ac.signal });

  requestCanvasResize();
  setSaveState('Pronto', '');
}

/* --------------------------------------------------------------------------
   PDF — slide allegate con penna, evidenziatore e note di testo
   -------------------------------------------------------------------------- */
function pdfViewHTML(session) {
  const top = `${subpageTopline(session)}
    ${sessionTabsHTML(session, 'pdf')}
    <div class="session-title-row"><h1 class="session-title display">${esc(session.title)}</h1></div>`;
  if (!session.pdf) {
    return `<div class="session-view pdf-view">${top}
      <div class="pdf-empty">
        <div class="pdf-empty-art">${icon('fileText')}</div>
        <h2>Porta qui le slide della lezione.</h2>
        <p>Allega il PDF che accompagna l'audio: lo mostriamo pagina per pagina e potrai scriverci sopra con la penna, evidenziare e lasciare note.</p>
        <button class="btn btn-primary btn-lg" id="btnAttachPdf" type="button">${icon('upload', 'sm')} Allega un PDF</button>
        <p class="pdf-empty-hint">Puoi anche allegare un PDF direttamente dalla home, insieme all'audio.</p>
      </div>
    </div>`;
  }
  const pdf = session.pdf;
  return `<div class="session-view pdf-view">
    ${top}
    <p class="doc-lead">${esc(pdf.name)} · ${pdf.pages} ${pdf.pages === 1 ? 'pagina' : 'pagine'} · le annotazioni si salvano da sole.</p>
    <div class="pdf-toolbar" id="pdfToolbar" role="toolbar" aria-label="Strumenti di annotazione del PDF">
      <div class="pdf-nav">
        <button class="icon-btn sm" id="pdfPrev" type="button" aria-label="Pagina precedente">${icon('chevronLeft')}</button>
        <span class="pdf-pageno"><strong id="pdfPageNow">1</strong> / <span id="pdfPageTotal">${pdf.pages}</span></span>
        <button class="icon-btn sm" id="pdfNext" type="button" aria-label="Pagina successiva">${icon('chevronRight')}</button>
      </div>
      <div class="pdf-tools">
        <button class="tb-btn pdf-tool is-active" type="button" data-pdf-tool="pen" aria-pressed="true">${icon('pencil', 'sm')} Penna</button>
        <button class="tb-btn pdf-tool" type="button" data-pdf-tool="highlighter" aria-pressed="false">${icon('marker', 'sm')} Evidenzia</button>
        <button class="tb-btn pdf-tool" type="button" data-pdf-tool="eraser" aria-pressed="false" title="Gomma: passa sopra un tratto per cancellarlo">${icon('x', 'sm')} Gomma</button>
        <button class="tb-btn pdf-tool" type="button" data-pdf-tool="text" aria-pressed="false">T Nuova nota</button>
      </div>
      <div class="pdf-colors" id="pdfColors">${PDF_INK_COLORS.map((c, i) => `<button class="pb-swatch ${i === 0 ? 'is-active' : ''}" type="button" data-pdf-color="${c}" style="background:${c}" aria-label="Colore ${c}"></button>`).join('')}</div>
      <div class="pdf-extra">
        <button class="tb-btn" id="pdfUndo" type="button" title="Annulla l'ultimo tratto">${icon('undo', 'sm')} Tratto</button>
        <button class="tb-btn" id="pdfClear" type="button" title="Svuota questa pagina">Pulisci pagina</button>
        <span class="doc-save" id="pdfSaveState">Pronto</span>
        <button class="icon-btn sm" id="btnPdfRemove" type="button" title="Rimuovi il PDF" aria-label="Rimuovi il PDF">${icon('trash', 'sm')}</button>
      </div>
    </div>
    <div class="pdf-stage">
      <div class="pdf-page tool-pen" id="pdfPage">
        <img id="pdfImage" alt="Pagina 1 del PDF" draggable="false">
        <canvas id="pdfCanvas" aria-label="Livello di annotazione della pagina PDF"></canvas>
        <div class="pdf-text-layer" id="pdfTextLayer"></div>
      </div>
    </div>
    <p class="editor-hint">Penna ed evidenziatore disegnano sulla pagina; con «Gomma» trascini sopra un tratto per cancellarlo. Con «Nuova nota» clicca un punto della pagina per aggiungere testo; la × elimina la nota.</p>
  </div>`;
}

async function renderSessionPdfView(seq, sid) {
  view.innerHTML = loadingSkeleton();
  let session, pdfNotes = { pages: {} };
  try {
    session = await api('/sessions/' + encodeURIComponent(sid));
    if (session.pdf) pdfNotes = await api('/sessions/' + encodeURIComponent(sid) + '/pdf_notes');
  } catch (err) {
    if (seq === routeSeq) renderSessionMissing(err.message);
    return;
  }
  if (seq !== routeSeq) return;
  document.title = 'PDF · ' + (session.title || 'Sbobina');
  view.innerHTML = pdfViewHTML(session);
  initPdfView(session, pdfNotes);
}

function initPdfView(session, pdfNotes) {
  const ac = new AbortController();
  onCleanup(() => ac.abort());
  const sid = session.id;

  const attachBtn = document.getElementById('btnAttachPdf');
  if (!session.pdf) {
    if (attachBtn) attachBtn.addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'application/pdf,.pdf';
      inp.addEventListener('change', async () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        attachBtn.disabled = true;
        attachBtn.textContent = 'Carico il PDF…';
        const fd = new FormData();
        fd.append('file', f, f.name);
        try {
          const r = await fetch('/api/sessions/' + encodeURIComponent(sid) + '/pdf', { method: 'POST', body: fd });
          let data = null;
          try { data = await r.json(); } catch (e) { data = null; }
          if (!r.ok) throw new Error((data && data.detail) || 'PDF non valido.');
          toast('PDF allegato: ' + ((data.pdf && data.pdf.name) || f.name), 'success', { timeout: 2400 });
          onRoute();
        } catch (e) {
          toast(e.message, 'error');
          attachBtn.disabled = false;
          attachBtn.innerHTML = `${icon('upload', 'sm')} Allega un PDF`;
        }
      });
      inp.click();
    });
    return;
  }

  const pageEl = document.getElementById('pdfPage');
  const img = document.getElementById('pdfImage');
  const canvas = document.getElementById('pdfCanvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const textLayer = document.getElementById('pdfTextLayer');
  const pageNow = document.getElementById('pdfPageNow');
  const btnPrev = document.getElementById('pdfPrev');
  const btnNext = document.getElementById('pdfNext');
  const saveEl = document.getElementById('pdfSaveState');
  const pageCount = Number(session.pdf.pages) || 1;
  let page = 1;
  let tool = 'pen';
  let color = PDF_INK_COLORS[0];
  let pagesData = JSON.parse(JSON.stringify((pdfNotes && pdfNotes.pages) || {}));
  let disposed = false;
  let saveTimer = null, savePromise = null, queued = false;
  let lastSaved = JSON.stringify(pagesData);
  let drawing = false, currentStroke = null, currentData = null;

  function setSaveState(text, cls) {
    if (saveEl) { saveEl.textContent = text; saveEl.className = 'doc-save' + (cls ? ' ' + cls : ''); }
  }
  function dataFor(n) { return pagesData[String(n)] || null; }
  function ensureData(n) {
    const key = String(n);
    if (!pagesData[key]) pagesData[key] = { strokes: [], texts: [] };
    if (!Array.isArray(pagesData[key].strokes)) pagesData[key].strokes = [];
    if (!Array.isArray(pagesData[key].texts)) pagesData[key].texts = [];
    return pagesData[key];
  }
  function isDirty() { return JSON.stringify(pagesData) !== lastSaved; }
  async function savePdfNow() {
    if (disposed) return;
    if (savePromise) { queued = true; return savePromise; }
    if (!isDirty()) return;
    const payload = { pages: pagesData };
    setSaveState('Salvataggio…', 'saving');
    savePromise = (async () => {
      try {
        await apiJSON('/sessions/' + encodeURIComponent(sid) + '/pdf_notes', 'PUT', payload);
        lastSaved = JSON.stringify(pagesData);
        if (!disposed) setSaveState('Salvato ✓', 'saved');
      } catch (err) {
        if (!disposed) { setSaveState('Non salvato', 'error'); toast('Salvataggio annotazioni non riuscito: ' + err.message, 'error'); }
      } finally {
        savePromise = null;
        if (queued && !disposed) { queued = false; savePdfNow(); }
      }
    })();
    return savePromise;
  }
  function scheduleSave(delay = 700) {
    if (disposed) return;
    setSaveState('Modifiche non salvate…', 'saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; savePdfNow(); }, delay);
  }
  onCleanup(() => {
    disposed = true;
    clearTimeout(saveTimer);
    if (isDirty()) {
      try {
        fetch('/api/sessions/' + encodeURIComponent(sid) + '/pdf_notes', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pages: pagesData }), keepalive: true,
        });
      } catch (e) { /* noop */ }
    }
  });
  window.addEventListener('pagehide', () => {
    if (!isDirty()) return;
    try {
      fetch('/api/sessions/' + encodeURIComponent(sid) + '/pdf_notes', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pages: pagesData }), keepalive: true,
      });
    } catch (e) { /* noop */ }
  }, { signal: ac.signal });

  /* ------ disegno / testo ------ */
  function redraw() {
    if (!ctx || disposed) return;
    const r = pageEl.getBoundingClientRect();
    const w = r.width, h = r.height;
    if (w < 10 || h < 10) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const d = dataFor(page);
    if (d && d.strokes) {
      for (const st of d.strokes) {
        if (!st.points || st.points.length < 2) continue;
        ctx.beginPath();
        ctx.strokeStyle = st.color || PDF_INK_COLORS[0];
        ctx.globalAlpha = st.tool === 'highlighter' ? 0.34 : 1;
        ctx.lineWidth = Math.max(1, Number(st.width || 0.004) * w);
        ctx.moveTo(st.points[0][0] * w, st.points[0][1] * h);
        for (let i = 1; i < st.points.length; i++) ctx.lineTo(st.points[i][0] * w, st.points[i][1] * h);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function renderTexts() {
    if (!textLayer) return;
    textLayer.innerHTML = '';
    const d = dataFor(page);
    if (!d || !d.texts) return;
    for (const item of d.texts) {
      const wrap = document.createElement('div');
      wrap.className = 'pdf-text-note';
      wrap.dataset.id = item.id;
      wrap.style.left = (item.x * 100) + '%';
      wrap.style.top = (item.y * 100) + '%';
      wrap.style.width = Math.max(6, (item.w || 0.3) * 100) + '%';
      const txt = document.createElement('div');
      txt.className = 'ptn-text';
      txt.contentEditable = 'true';
      txt.spellcheck = false;
      txt.textContent = item.text || '';
      txt.addEventListener('input', () => { item.text = txt.innerText; scheduleSave(500); });
      txt.addEventListener('blur', () => {
        if (!txt.innerText.trim()) { d.texts = d.texts.filter((x) => x !== item); renderTexts(); scheduleSave(60); }
      });
      txt.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') txt.blur(); });
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'ptn-del'; del.textContent = '×'; del.title = 'Elimina nota';
      del.setAttribute('aria-label', 'Elimina nota');
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        d.texts = d.texts.filter((x) => x !== item);
        renderTexts(); scheduleSave(60);
      });
      wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
      wrap.appendChild(txt); wrap.appendChild(del);
      textLayer.appendChild(wrap);
    }
  }

  function showPage(n) {
    page = Math.min(pageCount, Math.max(1, Number(n) || 1));
    if (pageNow) pageNow.textContent = String(page);
    if (btnPrev) btnPrev.disabled = page <= 1;
    if (btnNext) btnNext.disabled = page >= pageCount;
    drawing = false; currentStroke = null; currentData = null;
    renderTexts();
    pageEl.classList.remove('loading');
    img.alt = `Pagina ${page} del PDF`;
    img.src = '/api/sessions/' + encodeURIComponent(sid) + '/pdf/pages/' + page + '.png';
  }
  img.addEventListener('load', () => { if (!disposed) { redraw(); renderTexts(); } });
  img.addEventListener('error', () => { if (!disposed) toast('Non riesco a caricare questa pagina del PDF.', 'error'); });

  function isTextTarget(e) { return tool === 'text' && (e.target === img || e.target === pageEl); }
  pageEl.addEventListener('click', (e) => {
    if (!isTextTarget(e)) return;
    const r = img.getBoundingClientRect();
    const x = clamp((e.clientX - r.left) / Math.max(1, r.width), 0.0, 0.9);
    const y = clamp((e.clientY - r.top) / Math.max(1, r.height), 0.0, 0.92);
    const d = ensureData(page);
    const item = {
      id: 't' + Math.random().toString(36).slice(2, 12),
      x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000,
      w: 0.3, text: '',
    };
    d.texts.push(item);
    renderTexts();
    const el = textLayer.querySelector(`[data-id="${item.id}"] .ptn-text`);
    if (el) setTimeout(() => el.focus(), 0);
    scheduleSave(500);
  });

  function normalized(e) {
    const r = canvas.getBoundingClientRect();
    return [
      clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1),
      clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1),
    ];
  }
  function erasePdfAt(e) {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const d = ensureData(page);
    const before = (d.strokes || []).length;
    d.strokes = (d.strokes || []).filter((st) => !polylineTouchesPoint(st.points, px, py, 16, w, h));
    if (d.strokes.length !== before) {
      redraw();
      scheduleSave(120);
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (tool !== 'pen' && tool !== 'highlighter' && tool !== 'eraser') return;
    e.preventDefault();
    drawing = true;
    currentData = ensureData(page);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    if (tool === 'eraser') {
      currentStroke = null;
      erasePdfAt(e);
      return;
    }
    currentStroke = {
      tool,
      color: tool === 'highlighter' ? (color === PDF_INK_COLORS[0] ? '#f2ce55' : color) : color,
      width: tool === 'highlighter' ? 0.018 : 0.0035,
      points: [normalized(e)],
    };
    currentData.strokes.push(currentStroke);
    redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    if (tool === 'eraser') { erasePdfAt(e); return; }
    if (!currentStroke) return;
    const p = normalized(e);
    const last = currentStroke.points[currentStroke.points.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.0015) {
      currentStroke.points.push([Math.round(p[0] * 10000) / 10000, Math.round(p[1] * 10000) / 10000]);
      redraw();
    }
  });
  const endStroke = (e) => {
    if (!drawing) return;
    drawing = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    if (currentStroke && currentStroke.points.length < 2) {
      if (currentData) currentData.strokes.pop();
    }
    if (currentStroke) { redraw(); scheduleSave(60); }
    currentStroke = null; currentData = null;
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  /* ------ strumenti ------ */
  function setTool(t) {
    tool = t;
    $$('.pdf-tool', view).forEach((b) => {
      const on = b.dataset.pdfTool === t;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    pageEl.classList.remove('tool-pen', 'tool-highlighter', 'tool-text', 'tool-eraser');
    pageEl.classList.add('tool-' + t);
    if ((t === 'text' || t === 'eraser') && drawing) { drawing = false; currentStroke = null; }
  }
  $$('.pdf-tool', view).forEach((b) => b.addEventListener('click', () => setTool(b.dataset.pdfTool)));
  $$('[data-pdf-color]', view).forEach((b) => b.addEventListener('click', () => {
    color = b.dataset.pdfColor;
    $$('[data-pdf-color]', view).forEach((x) => x.classList.toggle('is-active', x === b));
  }));
  if (btnPrev) btnPrev.addEventListener('click', () => showPage(page - 1));
  if (btnNext) btnNext.addEventListener('click', () => showPage(page + 1));
  const undoBtn = document.getElementById('pdfUndo');
  if (undoBtn) undoBtn.addEventListener('click', () => {
    const d = dataFor(page);
    if (!d || !d.strokes || !d.strokes.length) return;
    d.strokes.pop(); redraw(); scheduleSave(60);
  });
  const clearBtn = document.getElementById('pdfClear');
  if (clearBtn) clearBtn.addEventListener('click', async () => {
    const d = dataFor(page);
    if (!d || (!d.strokes.length && !d.texts.length)) return;
    const ok = await confirmModal({ title: 'Pulire questa pagina?', body: `Tutte le annotazioni (tratti e note) della pagina ${page} verranno rimosse.`, confirmLabel: 'Pulisci', danger: true });
    if (ok) {
      d.strokes = []; d.texts = [];
      delete pagesData[String(page)];
      renderTexts(); redraw(); scheduleSave(60);
    }
  });
  const removeBtn = document.getElementById('btnPdfRemove');
  if (removeBtn) removeBtn.addEventListener('click', async () => {
    const ok = await confirmModal({ title: 'Rimuovere il PDF?', body: 'Il PDF e tutte le annotazioni su di esso verranno rimossi dalla sbobina. L\'audio e il documento di testo restano.', confirmLabel: 'Rimuovi', danger: true });
    if (!ok) return;
    try {
      await api('/sessions/' + encodeURIComponent(sid) + '/pdf', { method: 'DELETE' });
      toast('PDF rimosso', 'success', { timeout: 2000 });
      onRoute();
    } catch (e) { toast(e.message, 'error'); }
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || ['input', 'textarea', 'select'].includes((t.tagName || '').toLowerCase()))) {
      if ((e.ctrlKey || e.metaKey) && (e.key || '').toLowerCase() === 's') { e.preventDefault(); clearTimeout(saveTimer); savePdfNow(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key || '').toLowerCase() === 's') { e.preventDefault(); clearTimeout(saveTimer); savePdfNow(); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); showPage(page - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); showPage(page + 1); }
  }, { signal: ac.signal });

  if ('ResizeObserver' in window) {
    let raf = 0;
    const ro = new ResizeObserver(() => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; redraw(); }); });
    ro.observe(pageEl);
    onCleanup(() => { ro.disconnect(); if (raf) cancelAnimationFrame(raf); });
  }
  setSaveState('Pronto', '');
  showPage(1);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
