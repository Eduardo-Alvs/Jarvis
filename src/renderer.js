/* global jarvis, voice */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.,!?;]+/g, ' ').replace(/\s+/g, ' ').trim();
const fmtTime = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s % 60).padStart(2, '0'); };
const hhmm = (d = new Date()) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'agora' : m < 60 ? `${m} min` : hhmm(new Date(t)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IS_WIN = navigator.userAgent.includes('Windows');
const SYS = IS_WIN ? 'Windows' : 'sistema';

// ---------------------------------------------------------------- ícones (traço fino, consistentes)
const P = {
  home: '<path d="M3.5 10.5L12 4l8.5 6.5"/><path d="M5.5 9.5V20h13V9.5"/>',
  music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  social: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M10 8.8v6.4l5.2-3.2z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  auto: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M6 20h12"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 19.5l1.3-4.6A7.5 7.5 0 1 1 20 11.5z"/>',
  notif: '<path d="M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15.5 6 9"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  weather: '<path d="M8 3.5v1.2M3.5 8h1.2M4.8 4.8l.9.9M11.2 4.8l-.9.9"/><path d="M5.6 10.6A3 3 0 1 1 10.7 7"/><path d="M9 20h8a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8 13.6 3.2 3.2 0 0 0 9 20z"/>',
  bot: '<path d="M4 5.5h16v11H10l-5 4v-4H4z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
  bt: '<path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9"/>',
  apps: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  minimize: '<circle cx="17" cy="17" r="3"/><path d="M4 8V5a1 1 0 011-1h14a1 1 0 011 1v6M4 12v7a1 1 0 001 1h7"/>',
  restore: '<rect x="3.5" y="9" width="17" height="6" rx="3"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20.5 20.5l-4.8-4.8"/>',
  about: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4"/>',
  micOff: '<path d="M3 3l18 18M9 9v1.5a3 3 0 0 0 5 2.2M15 9.5V5.5a3 3 0 0 0-5.7-1.3M18.5 10.5a6.5 6.5 0 0 1-1 3.4M5.5 10.5a6.5 6.5 0 0 0 10.2 5.3M12 17v4"/>',
  cam: '<rect x="2.5" y="6" width="13.5" height="12" rx="2"/><path d="M16 10.5l5.5-3v9l-5.5-3"/>',
  camOff: '<path d="M3 3l18 18M16 16a2 2 0 0 1-2 2H4.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2H6M10 6h4a2 2 0 0 1 2 2v2.5l5.5-3v9"/>',
  share: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M12 14V8M9 10.5l3-3 3 3M8 20.5h8"/>',
  pickup: '<path d="M6.6 3.5h2.6l1.6 4.2-2 1.4a10.5 10.5 0 0 0 6.1 6.1l1.4-2 4.2 1.6v2.6a1.9 1.9 0 0 1-2 1.9A15.5 15.5 0 0 1 4.6 5.5a1.9 1.9 0 0 1 2-2z"/>',
  hang: '<path d="M3 14.5c5-4.7 13-4.7 18 0l-2.3 2.6-3.5-1.6.2-2.6a11 11 0 0 0-6.8 0l.2 2.6-3.5 1.6z"/>',
  send: '<path d="M5 12h13M13 6l6 6-6 6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  shield: '<path d="M12 3l7.5 3v6c0 4.6-3.2 7.8-7.5 9-4.3-1.2-7.5-4.4-7.5-9V6z"/><path d="M9 12l2 2 4-4"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>',
  speaker: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><circle cx="12" cy="14" r="3.5"/><path d="M12 6.5h.01"/>',
  gamepad: '<path d="M6.5 8h11a4 4 0 0 1 3.9 4.9l-.9 4a2.5 2.5 0 0 1-4.3 1.1L14.6 16H9.4l-1.6 2a2.5 2.5 0 0 1-4.3-1.1l-.9-4A4 4 0 0 1 6.5 8z"/><path d="M8 11v3M6.5 12.5h3M15.5 12h.01M17.5 13.5h.01"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  airplay: '<path d="M5 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1"/><path d="M12 15l5 6H7z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.6 4.5 4.5 0 0 0 7 18.5z"/>',
  fog: '<path d="M4 8.5h16M3 12.5h18M5 16.5h14"/>',
  drizzle: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15z"/><path d="M8 18.5v1M12 19.5v1M16 18.5v1"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15z"/><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/>',
  storm: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15z"/><path d="M12.5 15.5l-2 3.5h3l-2 3.5"/>',
  snow: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15z"/><path d="M8 19h.01M12 20.5h.01M16 19h.01M10 22h.01M14 22h.01"/>',
};
const F = {
  play: '<path d="M7 3.8c0-.8.9-1.3 1.6-.9l12 7.4c.7.4.7 1.4 0 1.8l-12 7.4c-.7.4-1.6-.1-1.6-.9z"/>',
  pause: '<rect x="5.5" y="3.5" width="4.5" height="17" rx="1.3"/><rect x="14" y="3.5" width="4.5" height="17" rx="1.3"/>',
  prev: '<path d="M11.5 6.2v11.6c0 .7-.8 1.1-1.3.7L2.6 12.7c-.5-.4-.5-1.1 0-1.5l7.6-5.8c.5-.4 1.3 0 1.3.8zM21.5 6.2v11.6c0 .7-.8 1.1-1.3.7l-7.6-5.8c-.5-.4-.5-1.1 0-1.5l7.6-5.8c.5-.4 1.3 0 1.3.8z"/>',
  next: '<path d="M2.5 6.2v11.6c0 .7.8 1.1 1.3.7l7.6-5.8c.5-.4.5-1.1 0-1.5L3.8 5.4c-.5-.4-1.3 0-1.3.8zM12.5 6.2v11.6c0 .7.8 1.1 1.3.7l7.6-5.8c.5-.4.5-1.1 0-1.5l-7.6-5.8c-.5-.4-1.3 0-1.3.8z"/>',
};
const icon = (n) => (F[n] ? `<svg class="i f" viewBox="0 0 24 24">${F[n]}</svg>` : `<svg class="i" viewBox="0 0 24 24">${P[n] || ''}</svg>`);
const paintIcons = (root = document) => $$('[data-icon]', root).forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
const letter = (s) => esc((String(s || '?').trim()[0] || '?').toUpperCase());

const TABS = [
  ['home', 'Início'], ['music', 'Música'], ['social', 'Social'], ['chat', 'Chats'], ['notif', 'Notificações e celular'],
  ['weather', 'Clima'], ['bot', 'Bot de IA'], ['bt', 'Bluetooth'], ['apps', 'Apps'], ['search', 'Pesquisa'], ['about', 'Sobre este PC'],
];

// ---------------------------------------------------------------- estado
let cfg = null;
let media = { none: true }, mediaAt = 0, artUrl = '';
let weather = null;
let notifs = [];
let unread = { whatsapp: 0, teams: 0 };
let battery = null, bt = null;
let botHistory = [];
let apps = [];
let svc = {};
let currentTab = 'home';
let call = { inCall: false }, extCall = { inCall: false };

const island = $('#island');
let state = 'compact', winW = 220, winH = 38, shrinkT, pinned = false, hoverT, leaveT, hovering = false, musicPeekT;
let activity = null, activityT;

// ---------------------------------------------------------------- tamanhos e estados
const hasMusic = () => !media.none && !!media.title;
const inCall = () => call.inCall || waCall.inCall || extCall.inCall;
let waCall = { inCall: false }, incoming = null;
let mini = false, miniUnread = 0;
const BOT = '<svg class="bot" viewBox="0 0 64 64"><line x1="32" y1="9" x2="32" y2="16" stroke="#ededf0" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="8" r="3.2" fill="#a9c7ff"/><rect x="11" y="16" width="42" height="34" rx="12" fill="#ededf0"/><rect x="17" y="24" width="30" height="16" rx="8" fill="#000"/><circle cx="25.5" cy="32" r="3.2" fill="#a9c7ff"/><circle cx="38.5" cy="32" r="3.2" fill="#a9c7ff"/></svg>';
function renderMini() {
  const el = $('#vMini'); if (!el) return;
  const art = hasMusic() && artUrl;
  el.classList.toggle('art', !!art);
  el.style.backgroundImage = art ? `url('${artUrl}')` : '';
  const dot = inCall() ? '<span class="dot call"></span>' : miniUnread ? '<span class="dot unread"></span>' : '';
  const eq = hasMusic() && media.status === 'Playing' ? '<span class="eq"><i></i><i></i><i></i></span>' : '';
  el.innerHTML = (art ? '' : BOT) + eq + dot;
  el.title = inCall() ? 'Em ligação · clique para abrir' : miniUnread ? `${miniUnread} notificação(ões) nova(s)` : 'Jarvis · clique para abrir, arraste para mover';
}
function renderMiniBtn() {
  $('#miniBtn').innerHTML = icon(mini ? 'restore' : 'minimize');
  $('#miniBtn').title = mini ? 'Voltar para a barra' : 'Minimizar para bolinha';
}
async function setMini(on) {
  mini = !!on; miniUnread = 0;
  await jarvis.setMini(mini);
  renderMini(); renderMiniBtn();
  pinned = false;
  winW = winH = 0; // reposiciona na hora (barra no topo ou bolinha no canto)
  setState(baseState());
}
function sizeFor(s) {
  if (s === 'mini') return [46, 46];
  if (s === 'expanded') return currentTab === 'chat' || currentTab === 'social' ? [1020, 680] : [840, 540];
  if (s === 'activity') return [activity?.reply ? 450 : 440, activity?.h || (activity?.reply ? 140 : 76)];
  if (s === 'music') return [390, 152];
  if (s === 'call') return [470, 52];
  return [hasMusic() ? 360 : 270, 38];
}
let stateSeq = 0;
async function setState(s) {
  const [w, h] = sizeFor(s);
  state = s;
  const seq = ++stateSeq; // uma mudança mais nova cancela a anterior que ainda espera a janela
  clearTimeout(shrinkT);
  const gw = Math.max(w, winW), gh = Math.max(h, winH);
  const mode = s === 'mini' ? 'mini' : '';
  if (s === 'mini' || winMode === 'mini') { winW = w; winH = h; clearTimeout(shrinkT); winMode = mode; await jarvis.resize(w, h, mode); }
  else if (gw !== winW || gh !== winH) { winW = gw; winH = gh; await jarvis.resize(gw, gh); }
  if (seq !== stateSeq) return;
  island.dataset.state = s;
  island.style.width = w + 'px';
  island.style.height = h + 'px';
  island.style.borderRadius = s === 'compact' ? '19px' : s === 'mini' ? '50%' : '';
  if (s === 'mini') renderMini();
  if (s !== 'mini' && (w < winW || h < winH)) shrinkT = setTimeout(() => { if (seq !== stateSeq) return; winW = w; winH = h; jarvis.resize(w, h); }, 520);
  placeChat();
}
const baseState = () => (activity?.force ? 'activity' : mini ? 'mini' : activity ? 'activity' : inCall() ? 'call' : 'compact');
let winMode = '';
function expand(tab) { if (tab) showTab(tab); if (state !== 'expanded') { if (state === 'mini') miniUnread = 0; setState('expanded'); } }
function collapse() {
  pinned = false;
  if (state === 'expanded' || state === 'music') setState(baseState());
}
function showMusicBalloon(peekMs) {
  if (state === 'expanded' || !hasMusic() || inCall()) return;
  clearTimeout(musicPeekT);
  setState('music');
  if (peekMs) musicPeekT = setTimeout(() => { if (!hovering && !pinned && state === 'music') setState(baseState()); }, peekMs);
}

island.addEventListener('mouseenter', () => {
  hovering = true;
  clearTimeout(leaveT); clearTimeout(musicPeekT);
  if (!cfg?.ui.hoverExpand || ['expanded', 'music', 'call', 'activity', 'mini'].includes(state)) return;
  hoverT = setTimeout(() => { if (!press) (hasMusic() ? showMusicBalloon() : expand()); }, 320);
});
island.addEventListener('mouseleave', () => {
  hovering = false;
  clearTimeout(hoverT);
  if ((state !== 'expanded' && state !== 'music') || pinned || dragging) return;
  if (document.activeElement && /INPUT|SELECT|TEXTAREA|WEBVIEW/.test(document.activeElement.tagName)) return;
  leaveT = setTimeout(collapse, 450);
});
// Segurar e arrastar move a ilha para os lados; clique simples abre; duplo clique volta ao centro.
let press = null, dragging = false;
island.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || state === 'expanded' || e.target.closest('button, input, form, a')) return;
  clearTimeout(hoverT);
  press = { x: e.screenX, y: e.screenY, id: e.pointerId };
  island.setPointerCapture(e.pointerId);
});
island.addEventListener('pointermove', (e) => {
  if (!press || dragging || Math.max(Math.abs(e.screenX - press.x), state === 'mini' ? Math.abs(e.screenY - press.y) : 0) < 6) return;
  dragging = true;
  island.classList.add('moving');
  jarvis.drag('start');
});
island.addEventListener('pointerup', (e) => {
  if (!press) return;
  const wasDrag = dragging;
  press = null; dragging = false;
  island.classList.remove('moving');
  if (wasDrag) { jarvis.drag('end'); return; }
  islandClick(e);
});
island.addEventListener('dblclick', (e) => { if (state !== 'expanded' && state !== 'mini' && !e.target.closest('button, input')) jarvis.drag('center'); });
island.addEventListener('mousedown', (e) => {
  if (state === 'expanded' || e.target.closest('button, input, form')) pinned = true;
});
function islandClick(e) {
  if (state === 'expanded') return;
  pinned = true;
  if (state === 'music') return expand('music');
  if (state === 'call') return expand();
  if (state === 'mini') return expand(miniUnread && !inCall() ? 'notif' : undefined);
  if (state === 'activity' && activity?.onClick) { const fn = activity.onClick; endActivity(); return fn(); }
  expand();
}
$('#miniBtn').addEventListener('click', () => setMini(!mini));
jarvis.onMini((on) => setMini(on));
jarvis.onBlur(() => {
  if (document.activeElement?.tagName === 'WEBVIEW' && document.hasFocus()) return; if (!listening && !(activity && activity.reply && $('.a-reply input')?.value)) collapse(); });
jarvis.onToggle((mode) => {
  if (state === 'expanded' && mode === 'toggle') return collapse();
  pinned = true; expand(); setTimeout(() => $('#cmd').focus(), 80);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { collapse(); if (state === 'activity') endActivity(); } });

function showActivity(a, ms = 4500) {
  if (a.force) {
    activity = a; renderActivity(); clearTimeout(activityT);
    if (ms) activityT = setTimeout(() => endActivity(), ms);
    return setState('activity');
  }
  if (mini && state !== 'expanded') {
    // na bolinha não abre balão: só marca e dá um pulinho
    if (!a.glyph || a.glyph !== 'check') miniUnread++;
    renderMini(); island.classList.remove('bump'); void island.offsetWidth; island.classList.add('bump');
    return;
  }
  activity = a;
  renderActivity();
  clearTimeout(activityT);
  if (ms) activityT = setTimeout(() => { if (!activity?.typing) endActivity(); }, ms);
  if (state !== 'expanded') setState('activity');
}
let queuedActivity = null;
function endActivity() {
  if (queuedActivity) { const q = queuedActivity; queuedActivity = null; activity = null; return showActivity(q, q.reply ? 9000 : 5000); }
  activity = null;
  clearTimeout(activityT);
  if (state === 'activity') setState(baseState());
}
function iconBox(n, cls = 'a-icon') {
  const img = n.icon || (svc[n.source] || null);
  if (img) return `<div class="${cls} ${n.icon ? '' : 'pad'}"><img src="${esc(img)}" alt=""></div>`;
  const ic = n.glyph || (n.source === 'celular' ? 'phone' : null);
  return `<div class="${cls}">${ic ? icon(ic) : letter(n.app || n.title)}</div>`;
}
function renderActivity() {
  const a = activity; if (!a) return;
  $('#activity').innerHTML = `
    <div class="a-row">${a.img ? `<div class="a-icon" style="background:center/cover url('${a.img}')"></div>` : iconBox(a)}
      <div class="a-text">${a.app ? `<div class="a-app">${esc(a.app)}</div>` : ''}<div class="a-title">${esc(a.title)}</div>${a.body ? `<div class="a-body">${esc(a.body)}</div>` : ''}</div>
      ${a.wave ? '<div class="wave" id="wave">' + '<i></i>'.repeat(9) + '</div>' : ''}</div>
    ${a.actions ? `<div class="a-actions">${a.actions.map((x, i) => `<button type="button" class="${x.cls}" data-act="${i}">${x.icon ? icon(x.icon) : ''}${esc(x.label)}</button>`).join('')}</div>` : ''}
    ${a.reply ? `<form class="a-reply"><input placeholder="Responder ${esc(a.chat || '')}" autocomplete="off"><button type="submit" title="Enviar">${icon('send')}</button></form>` : ''}`;
  $$('#activity [data-act]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); a.actions[+b.dataset.act].fn(); }));
  // altura sob medida: nada de texto cortado em cima ou embaixo
  const el = $('#activity'), W = a.reply ? 450 : 440;
  el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.width = W + 'px';
  a.h = Math.min(220, Math.max(64, Math.ceil(el.scrollHeight)));
  el.style.right = el.style.bottom = el.style.width = '';
  const f = $('#activity .a-reply');
  if (f) {
    const inp = $('input', f);
    const typing = () => { a.typing = true; clearTimeout(activityT); pinned = true; };
    inp.addEventListener('focus', typing); inp.addEventListener('input', typing);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = inp.value.trim(); if (!text || a.sending) return;
      a.sending = true; inp.readOnly = true; f.classList.add('sending');
      $('button', f).innerHTML = '<span class="spin"></span>';
      const r = await replyTo(a.source, a.chat, text);
      a.sending = false; a.typing = false;
      if (r.ok) showActivity({ glyph: 'check', app: a.app, title: 'Resposta enviada', body: `Para ${a.chat}` }, 1800);
      else replyFailed(a.source, a.chat, r.reason, text);
    });
  }
}

// ---------------------------------------------------------------- navegação
$('#nav').innerHTML = TABS.map(([id, label]) => `<button data-tab="${id}" title="${label}">${icon(id)}<span class="dotb" hidden></span></button>`).join('')
  + `<div class="spacer"></div><button data-tab="settings" title="Ajustes">${icon('settings')}</button>`;
$$('#nav button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(id) {
  const prev = currentTab;
  currentTab = id;
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
  $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === id));
  const dot = $(`#nav [data-tab="${id}"] .dotb`); if (dot) dot.hidden = true;
  if (id === 'weather' || id === 'home') loadWeather();
  if (id === 'bt') loadBt();
  if (id === 'settings') fillSettings();
  if (id === 'about') loadAbout();
  if (id === 'notif') loadPhone();
  if (id === 'bot') setTimeout(() => $('#botInput').focus(), 50);
  const big = (t) => t === 'chat' || t === 'social';
  if (state === 'expanded' && big(prev) !== big(id)) setState('expanded');
  if (id === 'social' && !swv[socialSvc]) selectSocial(socialSvc);
  placeChat();
}
$$('[data-go]').forEach((c) => c.addEventListener('click', (e) => { if (!e.target.closest('button')) showTab(c.dataset.go); }));
document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-open]'); if (o) jarvis.openExternal(o.dataset.open);
  const m = e.target.closest('[data-media]'); if (m) jarvis.media(m.dataset.media);
  const l = e.target.closest('a[data-url]'); if (l) { e.preventDefault(); jarvis.openExternal(l.dataset.url); }
  const c = e.target.closest('[data-call]'); if (c) callAction(c.dataset.call);
});

// ---------------------------------------------------------------- logos oficiais dos serviços
function setCallLogo(service) {
  const src = service === 'whatsapp' ? svc.whatsapp : svc.teams;
  if (src) $('#callLogo').src = $('#cbLogo').src = src;
}
async function loadServiceIcons() {
  try { svc = await jarvis.serviceIcons(); } catch { svc = {}; }
  $$('img[data-svc]').forEach((img) => { if (svc[img.dataset.svc]) img.src = svc[img.dataset.svc]; else img.remove(); });
  if (cfg) renderBotWho();
  setCallLogo();
  renderNotifs();
}

// ---------------------------------------------------------------- relógio, bateria, status, compacto
function tick() {
  if (cfg) {
    const h = new Date().getHours();
    $('#greet').textContent = `${h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}, ${cfg.userName}`;
    const d = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    $('#greetDate').textContent = d[0].toUpperCase() + d.slice(1);
  }
  renderStatus();
  renderCompact();
  if (hasMusic() && media.status === 'Playing') renderProgress();
  if (inCall()) renderCall();
}
setInterval(tick, 1000);

function batteryHtml() {
  if (!battery || !battery.isLaptop) return '';
  const pct = Math.round(battery.level * 100);
  return `<span class="battery ${battery.charging ? 'charging' : pct <= 20 ? 'low' : ''}" title="Bateria ${pct}%${battery.charging ? ', carregando' : ''}"><span class="shell"><span class="fill" style="width:${pct}%"></span></span>${pct}%</span>`;
}
(async () => {
  try {
    const b = await navigator.getBattery();
    const upd = () => {
      battery = { level: b.level, charging: b.charging, isLaptop: b.dischargingTime !== Infinity || b.level < 1 || b.chargingTime !== 0 };
      renderStatus(); renderCompact();
      if (!b.charging && Math.round(b.level * 100) === 15) showActivity({ glyph: 'warn', title: 'Bateria em 15%', body: 'Conecte o carregador.' }, 6000);
    };
    ['levelchange', 'chargingchange', 'dischargingtimechange'].forEach((ev) => b.addEventListener(ev, upd));
    upd();
  } catch { /* desktop */ }
})();
function renderStatus() {
  const btOn = bt?.devices?.some((d) => d.connected);
  $('#status').innerHTML = (btOn ? `<span title="Bluetooth conectado">${icon('bt')}</span>` : '')
    + batteryHtml()
    + (weather ? `<span>${wxIcon(weather.current.weather_code, weather.current.is_day)}${Math.round(weather.current.temperature_2m)}°</span>` : '')
    + `<span class="clock">${hhmm()}</span>`;
}
let lastCompact = '';
function renderCompact() {
  const total = unread.whatsapp + unread.teams;
  let left, mid, right = '';
  if (hasMusic()) {
    left = media.appIcon ? `<img src="${media.appIcon}" alt="" title="${esc(media.appName || '')}">` : icon('music');
    mid = `<span class="marquee"><b>${esc(media.title)}</b>${media.artist ? ' · ' + esc(media.artist) : ''}</span>`;
    right = `<div class="bars ${media.status === 'Playing' ? '' : 'paused'}"><i></i><i></i><i></i><i></i></div>`;
  } else {
    left = `<span class="time">${hhmm()}</span>`;
    mid = weather ? `<span style="display:inline-flex;align-items:center;gap:5px">${wxIcon(weather.current.weather_code, weather.current.is_day).replace('class="i"', 'class="i" style="width:14px;height:14px"')}${Math.round(weather.current.temperature_2m)}°</span>` : '';
  }
  right += (bt?.devices?.some((d) => d.connected) ? icon('bt') : '') + (total ? `<span class="count-dot">${total}</span>` : '') + batteryHtml();
  const html = left + '|' + mid + '|' + right;
  if (html === lastCompact) return;
  lastCompact = html;
  $('#cLeft').innerHTML = left; $('#cMid').innerHTML = mid; $('#cRight').innerHTML = right;
  const mq = $('#cMid .marquee');
  if (mq) { const shift = $('#cMid').clientWidth - mq.scrollWidth; mq.classList.toggle('run', shift < 0); mq.style.setProperty('--shift', shift - 10 + 'px'); }
}

// ---------------------------------------------------------------- música
jarvis.onMedia((m) => {
  const had = hasMusic();
  if (m.none || m.error || !m.title) media = { none: true };
  else {
    if (m.trackChanged) artUrl = m.art ? `data:image/png;base64,${m.art}` : '';
    media = m; mediaAt = Date.now();
    if (m.trackChanged && m.status === 'Playing' && state === 'compact' && !activity) showMusicBalloon(4500);
  }
  if (state === 'mini') renderMini();
  if (had !== hasMusic()) { if (state === 'compact') setState('compact'); if (state === 'music' && !hasMusic()) setState(baseState()); }
  renderMusic();
});
function renderMusic() {
  const has = hasMusic();
  const art = artUrl ? `background-image:url('${artUrl}')` : '';
  $('#mArt').style.cssText = art; $('#mArt').innerHTML = artUrl ? '' : icon('music');
  $('#mTitle').textContent = has ? media.title : 'Nada tocando';
  $('#mArtist').textContent = has ? (media.artist || media.album || '') : 'Abra o Spotify ou um vídeo no YouTube';
  $('#mApp').innerHTML = has && media.appName ? `${media.appIcon ? `<img src="${media.appIcon}" alt="">` : ''}${esc(media.appName)}` : '';
  const play = media.status === 'Playing' ? 'pause' : 'play';
  $$('#mPlay, #mbPlay').forEach((b) => { b.innerHTML = icon(play); });
  $$('[data-media="prev"]').forEach((b) => { b.innerHTML = icon('prev'); });
  $$('[data-media="next"]').forEach((b) => { b.innerHTML = icon('next'); });
  $('#homeMusic').innerHTML = has ? `
    <div class="home-music">
      <div class="art med" style="${art}">${artUrl ? '' : icon('music')}</div>
      <div class="m-info">
        <div class="m-app">${media.appIcon ? `<img src="${media.appIcon}" alt="">` : ''}${esc(media.appName || '')}</div>
        <div class="m-title" style="font-size:14px">${esc(media.title)}</div>
        <div class="m-artist">${esc(media.artist || '')}</div>
        <div class="m-ctrls"><button data-media="prev">${icon('prev')}</button><button data-media="toggle" class="play">${icon(play)}</button><button data-media="next">${icon('next')}</button></div>
      </div>
    </div>` : '<h3>Música</h3><p class="muted">Nada tocando agora.</p>';
  renderBalloon();
  renderProgress();
  renderCompact();
}
function outputName() {
  const d = bt?.devices?.find((x) => x.connected && /airpod|tws|fone|buds|head|speaker|caixa|jbl|sound|audio|fon|bt/i.test(x.name));
  return d ? d.name : 'este PC';
}
let lastBalloonArt = null;
function renderBalloon() {
  if (!hasMusic()) return;
  if (lastBalloonArt !== artUrl) {
    lastBalloonArt = artUrl;
    $('#mbArt').style.backgroundImage = artUrl ? `url('${artUrl}')` : '';
    $('#mbArt').innerHTML = artUrl ? '' : icon('music');
    $('#mbBg').style.backgroundImage = artUrl ? `url('${artUrl}')` : '';
  }
  const t = $('#mbTitle');
  const txt = media.artist ? `${media.title} • ${media.artist}` : media.title;
  if (t.textContent !== txt) {
    t.textContent = txt;
    requestAnimationFrame(() => { const shift = t.parentElement.clientWidth - t.scrollWidth; t.classList.toggle('run', shift < 0); t.style.setProperty('--shift', shift - 24 + 'px'); });
  }
  if (media.appIcon) $('#mbAppIcon').src = media.appIcon; else $('#mbAppIcon').removeAttribute('src');
  $('#mbSub').textContent = `${media.appName || 'Tocando'} · ouvindo em ${outputName()}`;
}
$('#mbOpen').innerHTML = icon('grid');
$('#mbOut').innerHTML = icon('airplay');
$('#mbOpen').addEventListener('click', () => expand('music'));
$('#mbOut').addEventListener('click', () => expand('bt'));
function renderProgress() {
  if (!hasMusic()) { $('#mBar').style.width = '0'; $('#mPos').textContent = $('#mDur').textContent = '0:00'; return; }
  const pos = media.pos + (media.status === 'Playing' ? (Date.now() - mediaAt) / 1000 : 0);
  const dur = media.dur || 0;
  const pct = dur ? Math.min(100, (pos / dur) * 100) + '%' : '0';
  $('#mBar').style.width = pct; $('#mbFill').style.width = pct;
  $('#mPos').textContent = $('#mbPos').textContent = fmtTime(pos);
  $('#mDur').textContent = dur ? fmtTime(dur) : '';
  $('#mbRem').textContent = dur ? '-' + fmtTime(Math.max(0, dur - pos)) : '';
}
// ---- busca de músicas (YouTube Music por padrão; Spotify com a conta do usuário)
let musicSrc = 'ytmusic', musicItems = [], musicSel = -1, musicSeq = 0, musicTimer = 0, spStatus = { connected: false };
function setMusicSrc(src, save) {
  musicSrc = src === 'spotify' ? 'spotify' : 'ytmusic';
  $$('#musicSrc button').forEach((b) => b.classList.toggle('on', b.dataset.src === musicSrc));
  if (save) jarvis.spotify('source', musicSrc).then((r) => { if (r.ok) spStatus = r.data; });
  runMusicSearch();
}
$$('#musicSrc button').forEach((b) => b.addEventListener('click', () => { setMusicSrc(b.dataset.src, true); $('#musicQ').focus(); }));
$('#musicQ').addEventListener('input', () => { clearTimeout(musicTimer); musicTimer = setTimeout(runMusicSearch, 320); });
$('#musicQ').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!musicItems.length) return;
    musicSel = (musicSel + (e.key === 'ArrowDown' ? 1 : -1) + musicItems.length) % musicItems.length;
    $$('#musicResults .m-row').forEach((r, i) => { r.classList.toggle('sel', i === musicSel); if (i === musicSel) r.scrollIntoView({ block: 'nearest' }); });
  } else if (e.key === 'Escape' && $('#musicQ').value) { e.stopPropagation(); $('#musicQ').value = ''; runMusicSearch(); }
});
$('#musicSearch').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearTimeout(musicTimer);
  if (!musicItems.length) await runMusicSearch();
  if (musicItems.length) playMusicItem(Math.max(0, musicSel));
});
function musicNote(html) { $('#musicResults').innerHTML = `<div class="m-note">${html}</div>`; }
function renderSpotifyConnect(err) {
  musicItems = [];
  $('#musicResults').innerHTML = `<div class="m-connect">
    <h3>${svc.spotify ? `<img class="svc" src="${svc.spotify}" alt="">` : ''}Conectar sua conta do Spotify</h3>
    <div class="muted" style="font-size:12.5px">O Spotify só libera a busca para apps conectados a uma conta. É feito uma vez só.</div>
    <ol>
      <li>Abra <a href="#" data-ext="https://developer.spotify.com/dashboard">developer.spotify.com/dashboard</a> e entre com sua conta.</li>
      <li>Clique em <b>Create app</b>. Nome: Jarvis. Em <b>Redirect URI</b> cole <code data-copy="${esc(spStatus.redirect || 'http://127.0.0.1:47802/callback')}">${esc(spStatus.redirect || 'http://127.0.0.1:47802/callback')}</code> e marque <b>Web API</b>.</li>
      <li>Copie o <b>Client ID</b> do app, cole aqui e clique em Conectar.</li>
    </ol>
    <div class="field-row"><input id="spClientId" placeholder="Client ID" value="${esc(spStatus.clientId || '')}" spellcheck="false"><button type="button" class="btn primary" id="spConnect">Conectar</button></div>
    ${err ? `<div class="err">${esc(err)}</div>` : ''}
  </div>`;
  $('#musicResults [data-ext]').addEventListener('click', (e) => { e.preventDefault(); jarvis.openExternal(e.target.dataset.ext); });
  $('#musicResults [data-copy]').addEventListener('click', (e) => { navigator.clipboard.writeText(e.target.dataset.copy); e.target.textContent = 'Copiado'; setTimeout(() => { e.target.textContent = e.target.dataset.copy; }, 1200); });
  $('#spConnect').addEventListener('click', async () => {
    const btn = $('#spConnect'); btn.disabled = true; btn.textContent = 'Aguardando login…';
    const r = await jarvis.spotify('connect', $('#spClientId').value);
    if (r.ok) { spStatus = r.data; runMusicSearch(); } else renderSpotifyConnect(r.error);
  });
}
async function runMusicSearch() {
  const q = $('#musicQ').value.trim(), seq = ++musicSeq;
  musicSel = -1;
  if (musicSrc === 'spotify' && !spStatus.connected) return renderSpotifyConnect();
  if (!q) { musicItems = []; $('#musicResults').innerHTML = ''; return; }
  if (!musicItems.length) musicNote('Buscando…');
  const r = await jarvis.musicSearch(q, musicSrc);
  if (seq !== musicSeq) return;
  if (!r.ok) {
    if (musicSrc === 'spotify' && /conect|expirou/i.test(r.error)) { spStatus.connected = false; return renderSpotifyConnect(r.error); }
    musicItems = []; return musicNote('Não consegui buscar agora: ' + esc(r.error));
  }
  musicItems = r.data;
  if (!musicItems.length) return musicNote(`Nada encontrado para “${esc(q)}”.`);
  $('#musicResults').innerHTML = musicItems.map((m, i) => `<button type="button" class="m-row" data-i="${i}">
    <span class="cover" style="background-image:url('${esc(m.thumb)}')"></span>
    <span class="txt"><div class="t">${esc(m.title)}</div><div class="s">${esc([m.artist, m.album].filter(Boolean).join(' · '))}</div></span>
    <span class="d">${esc(m.dur)}</span></button>`).join('')
    + (musicSrc === 'spotify' ? '<div class="m-note" style="text-align:right;padding:6px 8px"><a href="#" id="spOut">Desconectar Spotify</a></div>' : '');
  $$('#musicResults .m-row').forEach((b) => b.addEventListener('click', () => playMusicItem(+b.dataset.i)));
  $('#spOut')?.addEventListener('click', async (e) => { e.preventDefault(); const x = await jarvis.spotify('disconnect'); if (x.ok) spStatus = x.data; runMusicSearch(); });
}
async function playMusicItem(i) {
  const m = musicItems[i]; if (!m) return;
  const row = $$('#musicResults .m-row')[i]; row?.classList.add('busy');
  const r = await jarvis.musicPlay(m);
  row?.classList.remove('busy');
  if (!r.ok) return showActivity({ glyph: 'music', app: 'Música', title: 'Não consegui tocar', body: r.error }, 4000);
  const where = m.source === 'spotify' ? 'Spotify' : 'YouTube Music';
  showActivity({ img: m.thumb, source: m.source === 'spotify' ? 'spotify' : 'ytmusic', app: where, title: m.title, body: r.data.free ? 'Aberta no Spotify. Conta gratuita: aperte play no app.' : m.artist }, 2500);
}
async function initMusicSearch() {
  const r = await jarvis.spotify('status'); if (r.ok) spStatus = r.data;
  setMusicSrc(cfg?.music?.source || 'ytmusic');
}
/** "toca X" por voz/comando: busca na fonte preferida e toca o primeiro resultado. */
async function playSearch(q, where) {
  const src = where === 'spotify' || (where !== 'youtube' && musicSrc === 'spotify' && spStatus.connected) ? 'spotify' : 'ytmusic';
  if (src === 'spotify' && !spStatus.connected) return jarvis.openExternal('spotify:search:' + encodeURIComponent(q));
  const r = await jarvis.musicSearch(q, src);
  if (r.ok && r.data.length) { musicItems = r.data; return playMusicItem(0); }
  jarvis.openExternal(src === 'spotify' ? 'spotify:search:' + encodeURIComponent(q) : 'https://music.youtube.com/search?q=' + encodeURIComponent(q));
}

// ---------------------------------------------------------------- clima
const WX = {
  0: ['Céu limpo', 'sun'], 1: ['Poucas nuvens', 'weather'], 2: ['Parcialmente nublado', 'weather'], 3: ['Nublado', 'cloud'],
  45: ['Neblina', 'fog'], 48: ['Neblina', 'fog'], 51: ['Garoa fraca', 'drizzle'], 53: ['Garoa', 'drizzle'], 55: ['Garoa forte', 'drizzle'],
  56: ['Garoa congelante', 'drizzle'], 57: ['Garoa congelante', 'drizzle'], 61: ['Chuva fraca', 'rain'], 63: ['Chuva', 'rain'], 65: ['Chuva forte', 'rain'],
  66: ['Chuva congelante', 'rain'], 67: ['Chuva congelante', 'rain'], 71: ['Neve fraca', 'snow'], 73: ['Neve', 'snow'], 75: ['Neve forte', 'snow'], 77: ['Neve', 'snow'],
  80: ['Pancadas de chuva', 'rain'], 81: ['Pancadas de chuva', 'rain'], 82: ['Temporal', 'storm'], 85: ['Neve', 'snow'], 86: ['Neve', 'snow'],
  95: ['Trovoadas', 'storm'], 96: ['Trovoadas e granizo', 'storm'], 99: ['Trovoadas e granizo', 'storm'],
};
const wxIcon = (c, day = 1) => { const k = (WX[c] || [, 'cloud'])[1]; return icon(!day && (k === 'sun' || k === 'weather') ? 'moon' : k); };
const wxDesc = (c) => (WX[c] || ['—'])[0];
let weatherAt = 0;
async function loadWeather(force) {
  if (!force && weather && Date.now() - weatherAt < 15 * 60000) return renderWeather();
  const r = await jarvis.weather();
  if (!r.ok) { $('#weatherFull').innerHTML = `<p class="muted">Não consegui carregar o clima: ${esc(r.error)}</p>`; $('#homeWeather').innerHTML = '<h3>Clima</h3><p class="muted">Indisponível</p>'; return; }
  weather = r.data; weatherAt = Date.now();
  renderWeather();
}
function renderWeather() {
  if (!weather) return;
  const c = weather.current, d = weather.daily, h = weather.hourly;
  $('#homeWeather').innerHTML = `<div class="wx-mini">
      <div class="line"><h3 style="margin:0">${esc(weather.place || 'Clima')}</h3><span class="wx-icon">${wxIcon(c.weather_code, c.is_day)}</span></div>
      <div class="temp">${Math.round(c.temperature_2m)}°</div>
      <div class="muted">${wxDesc(c.weather_code)} · ${Math.round(d.temperature_2m_max[0])}° / ${Math.round(d.temperature_2m_min[0])}°</div></div>`;
  const now = Math.max(0, h.time.findIndex((t) => new Date(t) > new Date()) - 1);
  const hours = h.time.slice(now, now + 12).map((t, i) => `<div><span class="muted">${i === 0 ? 'Agora' : new Date(t).getHours() + 'h'}</span>${wxIcon(h.weather_code[now + i], 1)}<b>${Math.round(h.temperature_2m[now + i])}°</b><small>${h.precipitation_probability[now + i] ?? 0}%</small></div>`).join('');
  const days = d.time.map((t, i) => `<div><span>${i === 0 ? 'Hoje' : new Date(t + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>${wxIcon(d.weather_code[i])}
      <span class="rain">${d.precipitation_probability_max[i] ? d.precipitation_probability_max[i] + '% de chuva' : ''}</span><span class="lo">${Math.round(d.temperature_2m_min[i])}°</span><b>${Math.round(d.temperature_2m_max[i])}°</b></div>`).join('');
  $('#weatherFull').innerHTML = `
    <div class="wx-now">${wxIcon(c.weather_code, c.is_day)}<div class="temp">${Math.round(c.temperature_2m)}°</div>
      <div><div class="desc">${wxDesc(c.weather_code)}, ${esc(weather.place || '')}</div>
      <div class="muted">Sensação de ${Math.round(c.apparent_temperature)}° · umidade ${c.relative_humidity_2m}% · vento ${Math.round(c.wind_speed_10m)} km/h</div></div></div>
    <div class="wx-hours">${hours}</div><div class="wx-days">${days}</div>`;
  renderStatus(); renderCompact();
}
function weatherSentence() {
  if (!weather) return 'Ainda não carreguei o clima.';
  const c = weather.current, d = weather.daily;
  return `Em ${weather.place || 'sua cidade'} faz ${Math.round(c.temperature_2m)} graus, ${wxDesc(c.weather_code).toLowerCase()}. Máxima de ${Math.round(d.temperature_2m_max[0])} e mínima de ${Math.round(d.temperature_2m_min[0])}`
    + (d.precipitation_probability_max[0] ? `, com ${d.precipitation_probability_max[0]}% de chance de chuva.` : '.');
}
setInterval(() => loadWeather(true), 20 * 60000);

// ---------------------------------------------------------------- notificações
const SRC_NAME = { celular: 'Celular', whatsapp: 'WhatsApp', teams: 'Teams' };
jarvis.onNotify((n) => onNotify(n));
function onNotify(n) {
  n.app = n.app || SRC_NAME[n.source] || '';
  n.time = n.time || Date.now();
  notifs.unshift(n);
  notifs = notifs.slice(0, 100);
  renderNotifs();
  if ((n.source === 'whatsapp' || n.source === 'teams') && !(currentTab === 'chat' && state === 'expanded')) $('#nav [data-tab="chat"] .dotb').hidden = false;
  if (cfg?.ntfy.dnd) return;
  if (state === 'expanded') { if (currentTab !== 'notif') $('#nav [data-tab="notif"] .dotb').hidden = false; return; }
  const onClick = n.file ? () => jarvis.openPath(n.file)
    : (n.source === 'whatsapp' || n.source === 'teams') ? () => openChatApp(n.source, n.chat) : () => expand('notif');
  // não atropela uma resposta que está sendo digitada: mostra depois
  if (activity?.typing || activity?.sending) { queuedActivity = { ...n, reply: !!n.replyable, onClick }; return; }
  showActivity({ ...n, reply: !!n.replyable, onClick }, n.replyable ? 9000 : 5000);
}
window.__notify = onNotify;
const notifItem = (n, i) => `<div class="item" data-n="${i}">${iconBox(n, 'src')}
  <div class="txt"><div class="t0">${esc(n.app || '')}</div><div class="t1">${esc(n.title)}</div><div class="t2">${esc(n.body)}</div>
  ${n.replyable ? `<form class="reply-line" data-reply="${i}"><input placeholder="Responder" autocomplete="off"><button class="btn small" type="submit">Enviar</button></form>` : ''}</div>
  <time>${ago(n.time)}</time></div>`;
function renderNotifs() {
  $('#notifList').innerHTML = notifs.length ? notifs.map(notifItem).join('') : '<div class="empty">Nada por aqui.</div>';
  $('#homeNotif').innerHTML = notifs.length ? notifs.slice(0, 3).map((n) => `<div class="item">${iconBox(n, 'src')}<div class="txt"><div class="t1">${esc(n.title)}</div><div class="t2">${esc(n.body)}</div></div><time>${ago(n.time)}</time></div>`).join('') : '<div class="empty">Tudo em dia.</div>';
}
$('#notifList').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target.closest('[data-reply]'); if (!f) return;
  const n = notifs[+f.dataset.reply]; const inp = $('input', f); const text = inp.value.trim();
  if (!n || !text) return;
  inp.disabled = true;
  const r = await replyTo(n.source, n.chat, text);
  if (r.ok) { inp.value = ''; inp.placeholder = 'Enviado'; } else replyFailed(n.source, n.chat, r.reason, text);
  inp.disabled = false;
});
$('#notifList').addEventListener('click', (e) => {
  if (e.target.closest('form')) return;
  const it = e.target.closest('[data-n]'); if (!it) return;
  const n = notifs[+it.dataset.n];
  if (n?.file) jarvis.openPath(n.file);
  else if (n && (n.source === 'whatsapp' || n.source === 'teams')) openChat(n.source, n.chat);
});
$('#clearNotifs').addEventListener('click', () => { notifs = []; renderNotifs(); });
$('#dnd').addEventListener('change', async (e) => { cfg = await jarvis.saveConfig({ ntfy: { dnd: e.target.checked } }); });
$('#phoneForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = $('#phoneMsg').value.trim(); if (!t) return;
  const r = await jarvis.sendToPhone(t);
  $('#phoneMsg').value = ''; $('#phoneMsg').placeholder = r.ok ? 'Enviado' : 'Falhou: ' + r.error;
});

// ---------------------------------------------------------------- celular (QR)
let phoneLoaded = false;
async function loadPhone(reset) {
  if (phoneLoaded && !reset) return;
  const info = reset ? await jarvis.phoneReset() : await jarvis.phoneInfo();
  if (!info || !info.qr) { $('#pairSub').textContent = 'Não consegui iniciar o servidor do celular.'; return; }
  phoneLoaded = true;
  $('#qr').innerHTML = info.qr;
  $('#pairUrl').textContent = info.url;
  setPaired(info.device);
}
function setPaired(device) {
  $('#pairCard').classList.toggle('ok', !!device);
  $('#pairTitle').textContent = device ? `${device} conectado` : 'Conectar o celular';
  $('#pairSub').textContent = device
    ? 'Pronto. No celular você tem o controle remoto, o envio de arquivos e a configuração das notificações. Para outro aparelho, é só ler o código de novo.'
    : 'Aponte a câmera do celular para o código. A página que abrir configura o resto: notificações, controle remoto e envio de arquivos. O celular precisa estar no mesmo Wi-Fi.';
}
$('#pairReset').addEventListener('click', () => loadPhone(true));
jarvis.onPhoneHello((name) => {
  setPaired(name);
  if (state !== 'expanded') showActivity({ glyph: 'phone', app: 'Celular', title: `${name} conectado`, body: 'Controle remoto pronto no navegador do celular.' }, 4000);
});

// ---------------------------------------------------------------- chats dentro da ilha
const wv = { whatsapp: $('#chatHost webview[data-svc="whatsapp"]'), teams: $('#chatHost webview[data-svc="teams"]') };
let chatSvc = 'whatsapp';
const wvReady = { whatsapp: false, teams: false };
function selectChat(s) {
  chatSvc = s;
  $$('#chatSeg button').forEach((b) => b.classList.toggle('on', b.dataset.chatTab === s));
  Object.entries(wv).forEach(([k, el]) => el.classList.toggle('on', k === s));
  $('#chatHint').textContent = s === 'whatsapp' ? 'Primeira vez: no celular, WhatsApp › Aparelhos conectados › Conectar, e leia o código aqui.' : 'Entre com sua conta Microsoft uma vez.';
}
$$('#chatSeg button').forEach((b) => b.addEventListener('click', () => selectChat(b.dataset.chatTab)));
$('#chatReload').innerHTML = icon('refresh');
$('#chatReload').addEventListener('click', () => wv[chatSvc].reload());
// ---------------------------------------------------------------- social
// Os sites oficiais, cada um na sua página; a conta fica salva (persist:social).
const SOCIAL = {
  tiktok: { url: 'https://www.tiktok.com/foryou', name: 'TikTok', bg: false, phone: true },
  shorts: { url: 'https://www.youtube.com/shorts', name: 'Shorts', bg: false, phone: true },
  youtube: { url: 'https://www.youtube.com/', name: 'YouTube', bg: true }, // vídeo normal pode seguir tocando como áudio
  instagram: { url: 'https://www.instagram.com/reels/', name: 'Instagram', bg: false, phone: true, mobileUA: true },
  x: { url: 'https://x.com/home', name: 'X', bg: false },
};
// Versão de celular dos sites: vídeo em pé e rolagem infinita
const MOBILE_UA = `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${(navigator.userAgent.match(/Chrome\/(\d+)/) || [, '140'])[1]}.0.0.0 Mobile Safari/537.36`;
// Rola para o vídeo seguinte/anterior em qualquer um dos três sites
const SCROLL_JS = String.raw`((dir) => {
  const vids = [...document.querySelectorAll('video')].filter((v) => v.getBoundingClientRect().height > 100);
  const mid = innerHeight / 2;
  const cur = vids.find((v) => { const r = v.getBoundingClientRect(); return r.top <= mid && r.bottom >= mid; }) || vids[0];
  let el = cur;
  while (el && el !== document.body) {
    const st = getComputedStyle(el);
    if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 20) { el.scrollBy({ top: dir * el.clientHeight, behavior: 'smooth' }); return 'el'; }
    el = el.parentElement;
  }
  const key = dir > 0 ? 'ArrowDown' : 'ArrowUp';
  document.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, keyCode: dir > 0 ? 40 : 38, bubbles: true }));
  window.scrollBy({ top: dir * innerHeight, behavior: 'smooth' });
  return 'win';
})`;
// Rolar sozinho: quando o vídeo da vez termina (ou recomeça em loop), passa para o próximo
const AUTO_JS = String.raw`((on) => {
  window.__jAuto = on;
  if (window.__jAutoT) return true;
  window.__jAutoT = setInterval(() => {
    if (!window.__jAuto) return;
    const mid = innerHeight / 2;
    const v = [...document.querySelectorAll('video')].find((x) => { const r = x.getBoundingClientRect(); return r.height > 100 && r.top <= mid && r.bottom >= mid; });
    if (!v || !v.duration) return;
    if (v.__jLast != null && v.currentTime + 0.6 < v.__jLast && v.__jLast > v.duration - 1.5) { v.__jLast = null; window.__jNext && window.__jNext(); return; }
    if (v.ended) { v.__jLast = null; window.__jNext && window.__jNext(); return; }
    v.__jLast = v.currentTime;
  }, 400);
  return true;
})`;
let shortAuto = localStorage.getItem('shortAuto') === '1';
const swv = {};
let socialSvc = localStorage.getItem('socialSvc') || 'tiktok', socialShown = false;
const PAUSE_JS = `document.querySelectorAll('video, audio').forEach((v) => { try { v.pause(); } catch {} }); true`;
function pauseSocial(k) { try { swv[k]?.executeJavaScript(PAUSE_JS); } catch { /* ainda carregando */ } }
function selectSocial(k) {
  if (!SOCIAL[k]) k = 'tiktok';
  if (socialSvc !== k) pauseSocial(socialSvc);
  socialSvc = k; localStorage.setItem('socialSvc', k);
  $$('#socialSeg button').forEach((b) => b.classList.toggle('on', b.dataset.social === k));
  if (!swv[k]) {
    const el = document.createElement('webview');
    el.setAttribute('partition', 'persist:social');
    el.setAttribute('allowpopups', '');
    el.dataset.social = k;
    if (SOCIAL[k].phone) el.classList.add('phone');
    if (SOCIAL[k].mobileUA) el.setAttribute('useragent', MOBILE_UA);
    el.src = SOCIAL[k].url;
    el.addEventListener('dom-ready', () => el.insertCSS(SOCIAL[k].phone
      ? '::-webkit-scrollbar { width: 0 !important; height: 0 !important; } html, body { scrollbar-width: none !important; }'
      : '::-webkit-scrollbar { width: 8px; height: 8px; } ::-webkit-scrollbar-thumb { background: rgba(128,128,128,.35); border-radius: 4px; } ::-webkit-scrollbar-track { background: transparent; }').catch(() => {}));
    if (SOCIAL[k].phone) el.addEventListener('dom-ready', () => {
      el.executeJavaScript(`window.__jNext = () => ${SCROLL_JS}(1); ${AUTO_JS}(${shortAuto})`).catch(() => {});
    });
    $('#socialHost').append(el);
    swv[k] = el;
  }
  Object.entries(swv).forEach(([n, el]) => el.classList.toggle('on', n === k));
  $('#socialHost').classList.toggle('phone-mode', !!SOCIAL[k].phone);
  $('#socialHint').textContent = k === 'instagram' || k === 'x' ? 'Entre com sua conta uma vez; ela fica salva.' : k === 'tiktok' ? 'Role com a roda do mouse, as setas ou os botões ao lado.' : 'Entre com sua conta Google para ver suas inscrições.';
  if (currentTab === 'social') setTimeout(() => swv[k]?.focus(), 50);
}
$$('#socialSeg button').forEach((b) => b.addEventListener('click', () => selectSocial(b.dataset.social)));
$('#shortPrev').innerHTML = icon('up');
$('#shortNext').innerHTML = icon('down');
$('#shortAuto').innerHTML = icon('auto');
const shortScroll = (dir) => swv[socialSvc]?.executeJavaScript(`${SCROLL_JS}(${dir})`).catch(() => {});
$('#shortPrev').addEventListener('click', () => shortScroll(-1));
$('#shortNext').addEventListener('click', () => shortScroll(1));
function setShortAuto(on) {
  shortAuto = on; localStorage.setItem('shortAuto', on ? '1' : '0');
  $('#shortAuto').classList.toggle('on', on);
  $('#shortAutoLbl').textContent = on ? 'Auto ligado' : 'Auto';
  Object.entries(swv).forEach(([k, w]) => { if (SOCIAL[k].phone) w.executeJavaScript(`${AUTO_JS}(${on})`).catch(() => {}); });
}
$('#shortAuto').addEventListener('click', () => setShortAuto(!shortAuto));
setShortAuto(shortAuto);
// setas do teclado com o painel em foco também rolam
document.addEventListener('keydown', (e) => {
  if (currentTab !== 'social' || state !== 'expanded' || !SOCIAL[socialSvc]?.phone || /INPUT|TEXTAREA|WEBVIEW/.test(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); shortScroll(1); }
  if (e.key === 'ArrowUp') { e.preventDefault(); shortScroll(-1); }
});
$('#socialBack').innerHTML = icon('back');
$('#socialReload').innerHTML = icon('refresh');
$('#socialExt').innerHTML = icon('external');
$('#socialBack').addEventListener('click', () => { const w = swv[socialSvc]; if (w?.canGoBack()) w.goBack(); });
$('#socialReload').addEventListener('click', () => swv[socialSvc]?.reload());
$('#socialExt').addEventListener('click', () => { const w = swv[socialSvc]; if (w) { pauseSocial(socialSvc); jarvis.openExternal(w.getURL()); } });
function placeSocial() {
  const host = $('#socialHost');
  const show = state === 'expanded' && currentTab === 'social';
  host.classList.toggle('on', show);
  // saiu da aba ou fechou o painel: Reels/TikTok/Shorts param; YouTube segue como áudio
  if (socialShown && !show) Object.keys(swv).forEach((k) => { if (!SOCIAL[k].bg) pauseSocial(k); });
  socialShown = show;
  if (!show) return;
  requestAnimationFrame(() => {
    const slot = $('#socialSlot').getBoundingClientRect(), main = $('#main').getBoundingClientRect();
    Object.assign(host.style, { left: slot.left - main.left + 'px', top: slot.top - main.top + 'px', width: slot.width + 'px', height: slot.height + 'px' });
  });
}
new ResizeObserver(placeSocial).observe($('#socialSlot'));
$$('#socialSeg button').forEach((b) => b.classList.toggle('on', b.dataset.social === socialSvc));

function placeChat() {
  placeSocial();
  const host = $('#chatHost');
  const show = state === 'expanded' && currentTab === 'chat';
  host.classList.toggle('on', show);
  if (!show) return;
  requestAnimationFrame(() => {
    const slot = $('#chatSlot').getBoundingClientRect(), main = $('#main').getBoundingClientRect();
    Object.assign(host.style, { left: slot.left - main.left + 'px', top: slot.top - main.top + 'px', width: slot.width + 'px', height: slot.height + 'px' });
  });
}
new ResizeObserver(placeChat).observe($('#chatSlot'));
Object.entries(wv).forEach(([k, el]) => {
  el.addEventListener('dom-ready', () => { wvReady[k] = true; setTimeout(probeLogged, 4000); });
  el.addEventListener('page-title-updated', (e) => {
    const m = e.title.match(/\((\d+)\)/);
    unread[k] = m ? +m[1] : 0;
    $('#unreadWa').textContent = unread.whatsapp || ''; $('#unreadTeams').textContent = unread.teams || '';
    renderCompact();
  });
});
function openChat(service, chatName) {
  pinned = true;
  selectChat(service === 'teams' ? 'teams' : 'whatsapp');
  expand('chat');
  if (chatName) setTimeout(() => openConversation(service, chatName), 400);
}
jarvis.onChatOpen(({ service, url }) => {
  openChat(service);
  if (url) wv[service === 'teams' ? 'teams' : 'whatsapp'].loadURL(url);
});

// Automação mínima das páginas oficiais: abrir a conversa e enviar a resposta
const WA_OPEN = `async (name) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\\s+/g, ' ').trim().toLowerCase();
  const want = norm(name);
  const pane = () => document.querySelector('#pane-side');
  if (!pane()) return 'nologin';
  const header = () => norm((document.querySelector('#main header span[title], #main header span[dir="auto"]') || {}).textContent);
  const opened = () => !!document.querySelector('#main footer div[contenteditable="true"], #main footer [role="textbox"]');
  if (opened() && header() === want) return 'ok';
  // nomes na lista: exato > começa com > contém
  const find = () => {
    const els = [...pane().querySelectorAll('span[title], span[dir="auto"]')];
    const txt = (e) => norm(e.getAttribute('title') || e.textContent);
    return els.find((e) => txt(e) === want) || els.find((e) => txt(e).startsWith(want + ' ')) || els.find((e) => want.length > 3 && txt(e).includes(want));
  };
  const open = async (el) => {
    const row = el.closest('[role="listitem"], [role="row"], [role="gridcell"], [tabindex="-1"], [tabindex="0"]') || el;
    for (const t of ['mousedown', 'mouseup', 'click']) row.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
    for (let i = 0; i < 15; i++) { await sleep(150); if (opened()) return true; }
    return false;
  };
  let el = find();
  if (el && await open(el)) return 'ok';
  // procura pela caixa de pesquisa
  const boxes = [...document.querySelectorAll('#side [contenteditable="true"], [contenteditable="true"][data-tab="3"], #side input, input[role="textbox"], input[type="search"], [aria-label*="esquis" i][contenteditable="true"], input[aria-label*="esquis" i], input[aria-label*="earch" i], [aria-label*="earch" i][contenteditable="true"]')]
    .filter((b) => !b.closest('#main'));
  const box = boxes[0];
  if (!box) return 'nosearch';
  box.focus();
  if (box.tagName === 'INPUT') {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, name);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  } else { document.execCommand('selectAll'); document.execCommand('insertText', false, name); }
  el = null;
  for (let i = 0; i < 16 && !el; i++) { await sleep(250); el = find(); }
  if (el && await open(el)) return 'ok';
  // último recurso: Enter abre o primeiro resultado da pesquisa
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
  for (let i = 0; i < 12; i++) { await sleep(200); if (opened() && (header() === want || header().startsWith(want) || header().includes(want))) return 'ok'; }
  const sample = [...pane().querySelectorAll('span[title]')].slice(0, 4).map((e) => e.getAttribute('title')).join(' | ');
  return el ? 'noinput' : 'notfound:' + sample;
}`;
const WA_SEND = `async (text) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const input = document.querySelector('#main footer div[contenteditable="true"]');
  if (!input) return 'noinput';
  input.focus(); document.execCommand('insertText', false, text);
  await sleep(200);
  const send = document.querySelector('#main footer button[aria-label="Enviar"], #main footer button[aria-label="Send"], #main footer span[data-icon="send"], #main footer span[data-icon="wds-ic-send-filled"]');
  if (send) { (send.closest('button') || send).click(); return 'ok'; }
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
  return 'enter';
}`;
const TEAMS_OPEN = `async (name) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const items = () => [...document.querySelectorAll('[data-tid="chat-list-item"], [role="treeitem"], [data-tid*="chat-list"] [role="option"]')];
  if (!items().length) return 'nologin';
  const el = items().find((e) => (e.textContent || '').includes(name));
  if (!el) return 'notfound';
  el.click();
  for (let i = 0; i < 15; i++) { await sleep(200); if (document.querySelector('[data-tid="ckeditor"] [contenteditable="true"], div[contenteditable="true"][role="textbox"]')) return 'ok'; }
  return 'noinput';
}`;
const TEAMS_SEND = `async (text) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const box = document.querySelector('[data-tid="ckeditor"] [contenteditable="true"], div[contenteditable="true"][role="textbox"]');
  if (!box) return 'noinput';
  box.focus(); document.execCommand('insertText', false, text);
  await sleep(200);
  const send = document.querySelector('[data-tid="newMessageCommands-send"], button[name="send"], button[aria-label^="Enviar"], button[aria-label^="Send"]');
  if (send) { send.click(); return 'ok'; }
  return 'nosend';
}`;
async function runIn(service, fnSrc, arg, ms = 10000) {
  if (!wvReady[service]) return 'notready';
  let t;
  const timeout = new Promise((r) => { t = setTimeout(() => r('timeout'), ms); });
  try { return await Promise.race([wv[service].executeJavaScript(`(${fnSrc})(${JSON.stringify(arg)})`, true), timeout]); }
  catch { return 'error'; } finally { clearTimeout(t); }
}
// Sabe, sem travar, se o WhatsApp/Teams de dentro do Jarvis está conectado
const wvLogged = { whatsapp: false, teams: false };
const LOGGED_PROBE = {
  whatsapp: `() => !!document.querySelector('#pane-side')`,
  teams: `() => !!document.querySelector('[data-tid="chat-list-item"], [role="treeitem"], [data-tid="app-bar"], #app-bar')`,
};
async function probeLogged(only) {
  await Promise.all((only ? [only] : ['whatsapp', 'teams']).map(async (k) => { wvLogged[k] = (await runIn(k, LOGGED_PROBE[k], null, 1200)) === true; }));
}
setInterval(probeLogged, 15000);
/** Abre o app de verdade (WhatsApp Desktop / Teams) quando o de dentro do Jarvis não está conectado. */
function openChatApp(service, chatName) {
  if (wvLogged[service === 'teams' ? 'teams' : 'whatsapp']) return openChat(service, chatName);
  collapse();
  jarvis.openExternal(service === 'teams' ? 'msteams:' : 'whatsapp:');
}
async function openConversation(service, name) {
  const s = service === 'teams' ? 'teams' : 'whatsapp';
  return runIn(s, s === 'teams' ? TEAMS_OPEN : WA_OPEN, name);
}
/** Responde sem abrir nada na tela: abre a conversa por baixo e envia. */
async function replyTo(service, chatName, text) {
  const s = service === 'teams' ? 'teams' : 'whatsapp';
  if (!chatName) return { ok: false, reason: 'notfound' };
  if (!wvLogged[s]) await probeLogged(s);
  if (!wvLogged[s]) return { ok: false, reason: 'nologin' };
  const opened = await openConversation(s, chatName);
  if (opened !== 'ok') { console.warn('[resposta]', s, chatName, opened); return { ok: false, reason: String(opened).split(':')[0] }; }
  const sent = await runIn(s, s === 'teams' ? TEAMS_SEND : WA_SEND, text);
  return { ok: sent === 'ok' || sent === 'enter', reason: sent };
}
/** Explica por que não deu para responder, sem abrir nada sozinho. */
function replyFailed(service, chatName, reason, text) {
  const name = service === 'teams' ? 'Teams' : 'WhatsApp';
  const notConnected = reason === 'nologin' || reason === 'notready';
  showActivity({
    source: service, app: name,
    title: notConnected ? `Para responder por aqui, conecte o ${name} no Jarvis` : reason === 'timeout' ? `O ${name} demorou para responder` : `Não achei a conversa “${chatName}”`,
    body: (notConnected ? (service === 'teams' ? 'Clique para entrar com sua conta (só uma vez).' : 'Clique e leia o QR com o celular (só uma vez).')
      : 'Clique para abrir a conversa.') + (text ? ' Sua resposta foi copiada.' : ''),
    onClick: () => { openChat(service, notConnected ? null : chatName); },
  }, 9000);
  if (text) navigator.clipboard?.writeText(text).catch(() => {});
}

// ---------------------------------------------------------------- ligação (Teams)
const TEAMS_PROBE = `(() => {
  const q = (l) => { for (const s of l) { const e = document.querySelector(s); if (e) return e; } return null; };
  const byLabel = (re) => [...document.querySelectorAll('button[aria-label]')].find((b) => re.test(b.getAttribute('aria-label')));
  const hang = q(['#hangup-button', '[data-tid="call-hangup"]', '[data-tid="hangup-main-btn"]']) || byLabel(/^(sair|leave|desligar|hang up)/i);
  if (!hang) {
    const acc = byLabel(/^(aceitar|accept|atender|answer)/i);
    return { inCall: false, incoming: !!acc, caller: acc ? (document.querySelector('[data-tid="incoming-call-caller-name"], [data-tid*="caller"]')?.textContent || '').trim() : '' };
  }
  const mic = q(['#microphone-button', '[data-tid="toggle-mute"]']) || byLabel(/(microfone|microphone|mudo|mute)/i);
  const cam = q(['#video-button', '[data-tid="toggle-video"]']) || byLabel(/(c[aâ]mera|camera)/i);
  const lab = (e) => ((e && e.getAttribute('aria-label')) || '') + ' ' + ((e && e.getAttribute('data-state')) || '');
  const isOff = (l) => /(ativar|turn on|unmute|ligar|mic-off|video-off)/i.test(l) && !/(desativar|turn off|desligar)/i.test(l);
  return { inCall: true, muted: mic ? isOff(lab(mic)) : null, video: cam ? !isOff(lab(cam)) : null,
    title: document.title.replace(/\\s*\\|\\s*Microsoft Teams.*$/i, '').replace(/^\\(\\d+\\)\\s*/, '') };
})()`;
const TEAMS_ACT = `(a) => {
  const q = (l) => { for (const s of l) { const e = document.querySelector(s); if (e) return e; } return null; };
  const byLabel = (re) => [...document.querySelectorAll('button[aria-label]')].find((b) => re.test(b.getAttribute('aria-label')));
  const map = {
    mute: () => q(['#microphone-button', '[data-tid="toggle-mute"]']) || byLabel(/(microfone|microphone|mudo|mute)/i),
    video: () => q(['#video-button', '[data-tid="toggle-video"]']) || byLabel(/(c[aâ]mera|camera)/i),
    share: () => q(['#screenshare-button', '#share-button', '[data-tid="share-button"]', '[data-tid="callingButtons-screenShare"]']) || byLabel(/(compartilhar|share)/i),
    leave: () => q(['#hangup-button', '[data-tid="call-hangup"]', '[data-tid="hangup-main-btn"]']) || byLabel(/^(sair|leave|desligar|hang up)/i),
    accept: () => byLabel(/^(aceitar com [aá]udio|accept with audio)/i) || byLabel(/^(aceitar|accept|atender|answer)/i),
    decline: () => byLabel(/^(recusar|decline|rejeitar|ignorar|ignore)/i),
  };
  const el = map[a] && map[a]();
  if (!el) return false;
  el.click();
  return true;
}`;
async function probeCall() {
  if (wvReady.teams) {
    let s = { inCall: false };
    try { s = await wv.teams.executeJavaScript(TEAMS_PROBE); } catch { /* página trocando */ }
    const was = call.inCall;
    if (s.inCall) call = { ...s, source: 'jarvis', since: was ? call.since : Date.now() };
    else call = { inCall: false };
    if (was !== call.inCall) onCallChange();
    setIncoming('teams-jarvis', s.incoming ? { service: 'teams', caller: s.caller } : null);
  }
  // WhatsApp (dentro do Jarvis): ligação em andamento ou chegando
  if (wvReady.whatsapp && (wvLogged.whatsapp || waCall.inCall)) {
    const r = await jarvis.waCall('state');
    const was = waCall.inCall;
    if (r.inCall) waCall = { ...waCall, inCall: true, service: 'whatsapp', muted: r.muted, video: r.video, canShare: r.canShare,
      title: r.title && !/^whatsapp$/i.test(r.title) ? r.title : waCall.title || 'Ligação no WhatsApp', since: was ? waCall.since : Date.now(), window: r.window };
    else waCall = { inCall: false };
    if (was !== waCall.inCall) onCallChange(); else if (waCall.inCall) renderCall();
    setIncoming('whatsapp', r.incoming && !r.inCall ? { service: 'whatsapp', caller: r.title && !/^whatsapp$/i.test(r.title) ? r.title : '' } : null);
  }
  setTimeout(probeCall, inCall() || incoming ? 1200 : 2500);
}
jarvis.onWaCallWin((open) => { if (open) { probeCall(); } });
jarvis.onCallIncoming((inc) => setIncoming('teams-external', inc));
/** Chamada recebida: balão com Atender e Recusar, mesmo com o painel aberto ou na bolinha. */
const incomingFrom = {};
function setIncoming(key, inc) {
  const before = JSON.stringify(incomingFrom[key] || null);
  incomingFrom[key] = inc;
  if (before === JSON.stringify(inc || null)) return;
  const cur = Object.entries(incomingFrom).find(([, v]) => v);
  if (!cur) { if (incoming) { incoming = null; if (activity?.incoming) endActivity(); } return; }
  const [k, v] = cur;
  incoming = { ...v, key: k };
  const app = v.service === 'whatsapp' ? 'WhatsApp' : 'Teams';
  showActivity({
    source: v.service, app, incoming: true, force: true,
    title: v.caller ? `${v.caller} está ligando` : `Ligação no ${app}`, body: 'Chamada recebida',
    actions: [
      { label: 'Recusar', cls: 'decline', icon: 'hang', fn: () => answerCall('decline') },
      { label: 'Atender', cls: 'accept', icon: 'pickup', fn: () => answerCall('accept') },
    ],
    onClick: () => { if (incoming?.key === 'whatsapp') openChat('whatsapp'); else if (incoming?.key === 'teams-jarvis') openChat('teams'); else jarvis.callExternal('focus'); },
  }, 0);
}
async function answerCall(act) {
  const inc = incoming; if (!inc) return;
  let ok = false;
  if (inc.key === 'whatsapp') ok = !!(await jarvis.waCall(act)).ok;
  else if (inc.key === 'teams-jarvis') ok = (await runIn('teams', TEAMS_ACT, act)) === true;
  else ok = !!(await jarvis.callExternal(act)).ok;
  incomingFrom[inc.key] = null; incoming = null; endActivity();
  if (!ok) showActivity({ glyph: 'warn', title: `Não consegui ${act === 'accept' ? 'atender' : 'recusar'}`, body: 'Atenda pela janela do app.' }, 4000);
  setTimeout(probeCall, 600);
}
jarvis.onCallExternal((s) => {
  const was = inCall();
  extCall = s;
  if (was !== inCall()) onCallChange(); else renderCall();
});
const activeCall = () => (call.inCall ? call : waCall.inCall ? waCall : extCall);
function onCallChange() {
  renderCall();
  if (!inCall()) jarvis.sendCallState({ inCall: false });
  if (state === 'compact' || state === 'call' || state === 'activity') setState(baseState());
  if (state === 'mini') renderMini();
}
function renderCall() {
  const c = activeCall();
  if (!c.inCall) { if (!$('#callBar').hidden) { $('#callBar').hidden = true; placeChat(); } return; }
  // balão recolhido e barra dentro do painel aberto mostram o mesmo estado
  setCallLogo(c.service);
  for (const [timer, title, mute, video, share, hang] of [['#callTimer', '#callTitle', '#callMute', '#callVideo', '#callShare', '.v-call .hang'], ['#cbTimer', '#cbTitle', '#cbMute', '#cbVideo', '#cbShare', '#cbHang']]) {
    $(timer).textContent = fmtClock(Date.now() - (c.since || Date.now()));
    $(title).textContent = c.title || (c.service === 'whatsapp' ? 'Ligação no WhatsApp' : 'Chamada no Teams');
    $(mute).innerHTML = icon(c.muted ? 'micOff' : 'mic'); $(mute).classList.toggle('off', c.muted === true);
    $(mute).title = c.muted ? 'Ligar microfone' : 'Desligar microfone';
    $(video).innerHTML = icon(c.video ? 'cam' : 'camOff'); $(video).classList.toggle('on', c.video === true);
    $(video).title = c.video ? 'Desligar câmera' : 'Ligar câmera';
    $(share).innerHTML = icon('share');
    $(hang).innerHTML = icon('hang');
  }
  if ($('#callBar').hidden) { $('#callBar').hidden = false; placeChat(); }
  jarvis.sendCallState({ inCall: true, muted: c.muted, video: c.video, since: c.since, title: c.title });
}
async function callAction(a) {
  if (!call.inCall && waCall.inCall) {
    const before = { ...waCall };
    if (a === 'mute' && waCall.muted != null) waCall.muted = !waCall.muted;
    if (a === 'video' && waCall.video != null) waCall.video = !waCall.video;
    renderCall();
    const r = await jarvis.waCall(a);
    if (!r.ok) { waCall = before; renderCall(); showActivity({ glyph: 'warn', title: 'Não achei esse botão na ligação do WhatsApp', body: 'Use a janela da ligação.' }, 4000); }
    setTimeout(probeCall, 500);
    return;
  }
  if (call.inCall) {
    await runIn('teams', TEAMS_ACT, a);
    if (a === 'share') openChat('teams'); // a escolha da tela acontece na própria página
    setTimeout(async () => { try { const s = await wv.teams.executeJavaScript(TEAMS_PROBE); if (s.inCall) { call = { ...call, ...s }; renderCall(); } } catch { /* ignore */ } }, 500);
  } else if (extCall.inCall) {
    // resposta imediata na tela; o estado real do Teams chega logo depois e corrige se precisar
    const before = { ...extCall };
    if (a === 'mute') extCall.muted = !extCall.muted;
    if (a === 'video') extCall.video = !extCall.video;
    renderCall();
    const r = await jarvis.callExternal(a);
    if (!r.ok) {
      extCall = before; renderCall();
      showActivity({ glyph: 'warn', title: 'Não consegui falar com o Teams', body: r.error }, 4000);
    }
  }
}
function openCall() {
  if (call.inCall) openChat('teams');
  else if (waCall.inCall) { if (waCall.window) jarvis.waCall('focus'); else openChat('whatsapp'); }
  else if (extCall.inCall) jarvis.callExternal('focus');
}
$('#callApp').addEventListener('click', openCall);
$('#cbApp').addEventListener('click', openCall);
jarvis.onCallRemote((a) => callAction(a));

// ---------------------------------------------------------------- bluetooth
let btLoading = false;
async function loadBt() {
  if (btLoading) return; btLoading = true;
  if (!bt) $('#btList').innerHTML = '<div class="empty">Procurando dispositivos…</div>';
  const r = await jarvis.btList();
  btLoading = false;
  if (!r.ok) { $('#btList').innerHTML = `<div class="empty">${esc(r.error)}</div>`; return; }
  bt = r.data; renderBt();
}
function btGlyph(n) {
  return /airpod|tws|fone|buds|head|950bt|ear|jbl tune/i.test(n) ? 'headphones' : /speaker|caixa|som|boom|flip|charge/i.test(n) ? 'speaker'
    : /controller|controle|gamepad|xbox|dualsense/i.test(n) ? 'gamepad' : /galaxy|iphone|^s\d\d|phone|moto|xiaomi|redmi|pixel/i.test(n) ? 'phone' : 'bt';
}
function renderBt() {
  $('#btRadio').checked = bt.radio === 'On';
  const devs = [...(bt.devices || [])].sort((a, b) => b.connected - a.connected);
  $('#btList').innerHTML = bt.radio !== 'On' ? '<div class="empty">Bluetooth desligado.</div>'
    : devs.length ? devs.map((d) => `<div class="item bt-item ${d.connected ? 'connected' : ''}">
        <div class="src">${icon(btGlyph(d.name))}</div>
        <div class="txt"><div class="t1">${esc(d.name)}</div><div class="t2">${d.connected ? '<span class="on">Conectado</span>' : 'Pareado'}</div></div>
        <button class="btn ${d.connected ? 'ghost' : ''} small" data-bt="${d.address}" data-connect="${d.connected ? '' : '1'}">${d.connected ? 'Desconectar' : 'Conectar'}</button>
      </div>`).join('') : '<div class="empty">Nenhum dispositivo pareado.</div>';
  renderStatus(); renderCompact(); renderBalloon();
}
$('#btList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-bt]'); if (!b) return;
  b.disabled = true; b.textContent = b.dataset.connect ? 'Conectando…' : 'Desconectando…';
  await btSet(b.dataset.bt, !!b.dataset.connect);
});
async function btSet(address, connect) {
  const r = await jarvis.btSet(address, connect);
  if (!r.ok || !r.data.ok) {
    showActivity({ glyph: 'bt', title: 'Não deu pelo atalho rápido', body: `Abrindo o painel de Bluetooth do ${SYS}.` }, 4000);
    jarvis.openExternal('ms-settings-connectabledevices:devicediscovery');
  }
  setTimeout(loadBt, 2500);
  return r.ok && r.data.ok;
}
$('#btRadio').addEventListener('change', async (e) => { await jarvis.btRadio(e.target.checked); setTimeout(loadBt, 800); });
$('#btRefresh').addEventListener('click', loadBt);
setInterval(() => { if (state === 'expanded' && currentTab === 'bt') loadBt(); }, 15000);

// ---------------------------------------------------------------- apps
function appTile(a) {
  const ic = a.icon ? `<img src="${esc(a.icon)}" alt="">` : `<div class="fallback">${letter(a.name)}</div>`;
  return `<button class="tile" data-app="${a.id}" title="${esc(a.path || a.url)}">${ic}<span>${esc(a.name)}</span></button>`;
}
function renderApps() {
  $('#appTiles').innerHTML = apps.length ? apps.map(appTile).join('') : '<div class="empty">Nenhum app ainda. Use “Importar atalhos” para trazer os da área de trabalho.</div>';
  $('#homeApps').innerHTML = apps.length ? apps.slice(0, 8).map(appTile).join('') : '<div class="empty">Importe seus atalhos na aba Apps.</div>';
}
jarvis.onAppsChanged((list) => { apps = list; renderApps(); });
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-app]'); if (!t) return;
  const r = await jarvis.launchApp(t.dataset.app);
  if (!r.ok) showActivity({ glyph: 'warn', title: 'Não abriu', body: r.error }); else collapse();
});
document.addEventListener('contextmenu', async (e) => {
  const t = e.target.closest('[data-app]'); if (!t) return;
  e.preventDefault();
  const a = apps.find((x) => x.id === t.dataset.app);
  if (a && confirm(`Remover “${a.name}” do Jarvis?`)) { apps = await jarvis.removeApp(a.id); renderApps(); }
});
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName !== 'IMG' || !img.closest('.tile, .pick')) return;
  const f = document.createElement('div'); f.className = 'fallback';
  f.textContent = (img.closest('.tile, .pick').querySelector('span')?.textContent || '?')[0].toUpperCase();
  img.replaceWith(f);
}, true);
$('#pickApps').addEventListener('click', async () => { pinned = true; apps = await jarvis.pickApps(false); renderApps(); });
$('#pickFolder').addEventListener('click', async () => { pinned = true; apps = await jarvis.pickApps(true); renderApps(); });

// importar atalhos (área de trabalho e menu Iniciar)
let scan = [];
$('#importApps').addEventListener('click', async () => {
  pinned = true;
  $('#importSheet').hidden = false;
  $('#importList').innerHTML = '<div class="empty">Lendo seus atalhos…</div>';
  scan = await jarvis.scanApps();
  renderImport();
});
function renderImport() {
  const f = norm($('#importFilter').value || '');
  const groups = {};
  scan.forEach((it, i) => { if (!f || norm(it.name).includes(f)) (groups[it.group] = groups[it.group] || []).push([it, i]); });
  $('#importList').innerHTML = Object.entries(groups).map(([g, list]) => `<h4>${esc(g)}</h4>` + list.map(([it, i]) => `
    <label class="pick"><input type="checkbox" data-i="${i}" ${it.checked || it.added ? 'checked' : ''} ${it.added ? 'disabled' : ''}>
      ${it.icon ? `<img src="${esc(it.icon)}" alt="">` : `<div class="fallback">${letter(it.name)}</div>`}
      <span>${esc(it.name)}</span><small>${it.added ? 'já adicionado' : esc(it.kind || '')}</small></label>`).join('')).join('') || '<div class="empty">Nada encontrado.</div>';
  updateImportBtn();
}
function updateImportBtn() { const n = scan.filter((s) => s.checked && !s.added).length; $('#importAdd').textContent = n ? `Adicionar ${n}` : 'Adicionar'; $('#importAdd').disabled = !n; }
$('#importList').addEventListener('change', (e) => { const i = e.target.dataset.i; if (i != null) { scan[+i].checked = e.target.checked; updateImportBtn(); } });
$('#importFilter').addEventListener('input', renderImport);
$('#importAll').addEventListener('click', () => { scan.forEach((s) => { if (s.group === 'Área de trabalho' && !s.added) s.checked = true; }); renderImport(); });
$('#importCancel').addEventListener('click', () => { $('#importSheet').hidden = true; });
$('#importAdd').addEventListener('click', async () => {
  const items = scan.filter((s) => s.checked && !s.added).map((s) => s.path);
  $('#importAdd').textContent = 'Adicionando…';
  apps = await jarvis.addApps(items);
  $('#importSheet').hidden = true; $('#importFilter').value = '';
  renderApps();
});

// arrastar e soltar: apps, arquivos, links e link de reunião do Teams
let dragDepth = 0;
document.addEventListener('dragenter', (e) => {
  e.preventDefault();
  if (dragDepth++ === 0) { island.classList.add('dragging'); if (state !== 'expanded') { pinned = true; expand('apps'); } }
});
document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; island.classList.remove('dragging'); } });
document.addEventListener('dragover', (e) => {
  e.preventDefault();
  $$('.tile.drop-target').forEach((t) => t.classList.remove('drop-target'));
  const tile = e.target.closest('[data-app]');
  if (tile) tile.classList.add('drop-target');
  island.classList.toggle('dragging', !tile);
});
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0; island.classList.remove('dragging');
  $$('.tile.drop-target').forEach((t) => t.classList.remove('drop-target'));
  const files = [...e.dataTransfer.files].map((f) => jarvis.pathForFile(f)).filter(Boolean);
  const urls = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split(/\r?\n/).map((u) => u.trim()).filter((u) => /^https?:/.test(u));
  const meet = urls.find((u) => /teams\.(microsoft|live)\.com\/(l\/meetup-join|meet)|teams\.cloud\.microsoft/i.test(u));
  if (meet) { openChat('teams'); wv.teams.loadURL(meet); return; }
  const tile = e.target.closest('[data-app]');
  if (tile && files.length) {
    const r = await jarvis.launchApp(tile.dataset.app, files);
    if (!r.ok) showActivity({ glyph: 'warn', title: 'Não abriu', body: r.error });
    return;
  }
  const items = [...files, ...urls];
  if (!items.length) return;
  apps = await jarvis.addApps(items);
  renderApps(); showTab('apps');
});

// ---------------------------------------------------------------- pesquisa + resumo
function md(text) {
  return esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*•]\s+/gm, '• ').replace(/\n/g, '<br>');
}
async function doSearch(q) {
  expand('search');
  $('#searchOut').innerHTML = `<div class="summary"><h3>Resumo</h3><span class="typing">Pesquisando “${esc(q)}”</span></div>`;
  const r = await jarvis.search(q);
  if (!r.ok) { $('#searchOut').innerHTML = `<div class="summary">Erro na pesquisa: ${esc(r.error)}</div>`; return null; }
  const { results, summary, summaryError } = r.data;
  const cite = (html) => html.replace(/\[(\d+)\]/g, (m, n) => (results[n - 1] ? `<a data-url="${esc(results[n - 1].url)}">[${n}]</a>` : m));
  $('#searchOut').innerHTML = `<div class="summary"><h3>Resumo</h3>${summary ? cite(md(summary)) : `<span class="muted">${esc(summaryError || 'Sem resumo.')}</span>`}</div>`
    + (results.map((x, i) => `<div class="result"><a class="rt" data-url="${esc(x.url)}">${i + 1}. ${esc(x.title)}</a><div class="ru">${esc(x.url)}</div><div class="rs">${esc(x.snippet)}</div></div>`).join('') || '<div class="empty">Nenhum resultado.</div>');
  return summary;
}

// ---------------------------------------------------------------- bot
const SYSTEM = () => ({ role: 'system', content: `Você é o Jarvis, assistente pessoal no computador do usuário. Responda em português do Brasil, de forma útil e concisa. Agora são ${new Date().toLocaleString('pt-BR')}.` });
function renderBot(pending) {
  $('#botLog').innerHTML = botHistory.map((m) => `<div class="msg ${m.role}">${m.role === 'assistant' ? md(m.content) : esc(m.content)}</div>`).join('')
    + (pending ? '<div class="msg assistant typing">Pensando</div>' : '')
    || '<div class="empty">Pergunte qualquer coisa. Na barra de cima, Ctrl+Enter manda direto para cá.</div>';
  $('#botLog').scrollTop = 1e9;
}
async function askBot(text) {
  expand('bot');
  showBotConnect(false);
  botHistory.push({ role: 'user', content: text });
  renderBot(true);
  const r = await jarvis.ai([SYSTEM(), ...botHistory.slice(-20)]);
  if (r.ok) botHistory.push({ role: 'assistant', content: r.data });
  renderBot(false);
  if (!r.ok) {
    $('#botLog').insertAdjacentHTML('beforeend', `<div class="msg error">${esc(r.error)}${r.needsLogin ? '<br><button type="button" class="btn small primary" data-bot-login>Entrar num bot grátis</button>' : ''}</div>`);
    $('#botLog [data-bot-login]:last-of-type')?.addEventListener('click', () => showBotConnect(true));
    $('#botLog').scrollTop = 1e9;
  }
  return r.ok ? r.data : null;
}

// ---- escolher / entrar num bot
const BOTS = [
  { p: 'openrouter', name: 'Muse e outros', sub: 'OpenRouter', tag: 'Recomendado', how: 'auto', wide: true,
    desc: 'Muse da Meta, GLM e Gemma de graça. Entre com Google, GitHub ou e-mail: o Jarvis conecta sozinho.' },
  { p: 'groq', name: 'Groq', sub: 'Llama', how: 'copy', desc: 'Muito rápido e grátis. A mesma conta libera os comandos de voz.' },
  { p: 'gemini', name: 'Gemini', sub: 'Google', how: 'copy', desc: 'Grátis com a sua conta Google.' },
  { p: 'xai', name: 'Grok', sub: 'xAI', how: 'copy', desc: 'Precisa de créditos pagos na xAI.' },
  { p: 'free', name: 'Sem conta', sub: 'Pollinations', how: 'use', desc: 'Funciona na hora, mas responde só 1 vez a cada 45 segundos.' },
  { p: 'ollama', name: 'Ollama', sub: 'no seu PC', how: 'use', desc: 'Roda offline no seu computador. Precisa instalar o Ollama.' },
];
const KEY_STEPS = {
  groq: ['Entre (ou crie a conta) na página que abriu.', 'Clique em <b>Create API Key</b> e dê um nome, ex.: Jarvis.', 'Clique em <b>Copy</b>. O Jarvis pega a chave sozinho.'],
  gemini: ['Entre com sua conta Google na página que abriu.', 'Clique em <b>Criar chave de API</b>.', 'Copie a chave. O Jarvis pega sozinho.'],
  xai: ['Entre na página que abriu.', 'Em <b>API Keys</b>, crie uma chave.', 'Copie a chave. O Jarvis pega sozinho.'],
};
let botLoginBusy = '', botLoginErr = {};
const botAv = (p, name) => `<span class="bot-av">${svc[p] ? `<img src="${svc[p]}" alt="">` : esc((name || p)[0])}</span>`;
function renderBotWho() {
  const p = cfg.ai.provider, b = BOTS.find((x) => x.p === p);
  $('#botWho').innerHTML = `${botAv(p, b?.name)}<span>${esc(b ? b.name : cfg.providers[p]?.name || p)}</span><span class="m">${esc(cfg.ai.model)}</span>${icon('down')}`;
}
function showBotConnect(on) {
  $('#botConnect').hidden = !on;
  $('#botLog').hidden = $('#botForm').hidden = !!on;
  if (on) renderBotConnect();
}
function renderBotConnect() {
  $('#botConnect').innerHTML = `<p>Escolha com qual IA conversar. Todas têm opção grátis.</p><div class="bot-grid">${BOTS.map((b) => {
    const using = cfg.ai.provider === b.p && (b.how === 'use' || cfg.hasKey[b.p]);
    const busy = botLoginBusy === b.p, err = botLoginErr[b.p];
    const body = busy
      ? (b.how === 'auto'
        ? '<div class="wait">Termine o login na página que abriu no navegador…</div>'
        : `<ol>${KEY_STEPS[b.p].map((s) => `<li>${s}</li>`).join('')}</ol><div class="wait">Esperando você copiar a chave…</div>
           <div class="field-row" style="margin-top:0"><input data-paste="${b.p}" placeholder="ou cole a chave aqui" spellcheck="false"><button type="button" class="btn small" data-save="${b.p}">Salvar</button></div>`)
      : `<div class="ds">${esc(b.desc)}</div>`;
    const btn = busy ? `<button type="button" class="btn small ghost" data-cancel>Cancelar</button>`
      : using ? '<span class="muted" style="font-size:12px">Em uso</span>'
      : `<button type="button" class="btn small ${b.how === 'auto' ? 'primary' : ''}" data-bot="${b.p}">${b.how === 'use' ? 'Usar' : cfg.hasKey[b.p] ? 'Usar' : 'Entrar'}</button>`;
    return `<div class="bot-card ${b.wide ? 'wide' : ''} ${using ? 'on' : ''}">
      <div class="hd">${botAv(b.p, b.name)}<div><div class="nm">${esc(b.name)}</div><div class="muted" style="font-size:12px">${esc(b.sub)}</div></div>${b.tag ? `<span class="tag">${b.tag}</span>` : ''}</div>
      ${body}${err ? `<div class="err">${esc(err)}</div>` : ''}<div class="ft">${btn}</div></div>`;
  }).join('')}</div>`;
  $$('#botConnect [data-bot]').forEach((el) => el.addEventListener('click', () => connectBot(el.dataset.bot)));
  $$('#botConnect [data-save]').forEach((el) => el.addEventListener('click', () => {
    const v = $(`#botConnect [data-paste="${el.dataset.save}"]`).value.trim(); if (v) { jarvis.aiConnectCancel(); connectBot(el.dataset.save, v); }
  }));
  $('#botConnect [data-cancel]')?.addEventListener('click', () => { jarvis.aiConnectCancel(); });
}
async function connectBot(p, key) {
  const b = BOTS.find((x) => x.p === p);
  // já tem chave salva: só troca
  if (!key && b.how !== 'use' && cfg.hasKey[p]) { cfg = await jarvis.saveConfig({ ai: { provider: p, baseUrl: cfg.providers[p].baseUrl, model: cfg.providers[p].model } }); return botConnected(); }
  botLoginBusy = b.how === 'use' ? '' : p; delete botLoginErr[p]; pinned = true;
  renderBotConnect();
  const r = await jarvis.aiConnect(p, key);
  if (botLoginBusy === p) botLoginBusy = '';
  if (!r.ok) { if (r.error !== 'cancelado') botLoginErr[p] = r.error; return renderBotConnect(); }
  cfg = r.data; botConnected();
}
function botConnected() {
  applyConfig(); renderBotWho(); showBotConnect(false);
  const b = BOTS.find((x) => x.p === cfg.ai.provider);
  $('#botLog').insertAdjacentHTML('beforeend', `<div class="msg assistant">Pronto, agora você está falando com <b>${esc(b?.name || cfg.ai.provider)}</b>${cfg.ai.provider === 'free' ? ' (1 resposta a cada 45 segundos)' : ''}. Pode perguntar.</div>`);
  $('#botInput').focus();
}
$('#botWho').addEventListener('click', () => showBotConnect($('#botConnect').hidden));
$('#botForm').addEventListener('submit', (e) => { e.preventDefault(); const t = $('#botInput').value.trim(); if (!t) return; $('#botInput').value = ''; askBot(t); });
$('#botClear').addEventListener('click', () => { botHistory = []; renderBot(); });

// ---------------------------------------------------------------- comandos (texto, voz ou celular)
function findApp(name) {
  const n = norm(name).replace(/^(o|a|os|as|meu|minha)\s+/, '');
  return apps.find((a) => norm(a.name) === n) || apps.find((a) => norm(a.name).includes(n) || n.includes(norm(a.name)));
}
function findBt(name) {
  const n = norm(name);
  return bt?.devices?.find((d) => norm(d.name) === n) || bt?.devices?.find((d) => norm(d.name).includes(n) || n.includes(norm(d.name)));
}
function quickParse(raw) {
  const t = norm(raw);
  let m;
  if (/^(pausa|pausar|pause|para (a )?musica|parar (a )?musica)$/.test(t)) return { action: 'media', arg: 'pause' };
  if (/^(play|continua|continuar|despausa|volta a tocar|toca|tocar)$/.test(t)) return { action: 'media', arg: 'play' };
  if (/^(proxima|pula|pular|avanca|next)( musica| faixa)?$/.test(t)) return { action: 'media', arg: 'next' };
  if (/^(anterior|volta|voltar)( musica| faixa)?$|^musica anterior$/.test(t)) return { action: 'media', arg: 'prev' };
  if (/^(aumenta|aumentar|sobe) (o )?volume$/.test(t)) return { action: 'media', arg: 'volup' };
  if (/^(abaixa|abaixar|diminui|diminuir) (o )?volume$/.test(t)) return { action: 'media', arg: 'voldown' };
  if (/^(muta|mutar|silencia o som)$/.test(t)) return { action: 'media', arg: 'mute' };
  if (/^(desliga|desligar|encerra|sai da) (a )?(chamada|ligacao|reuniao)$/.test(t)) return { action: 'call', arg: 'leave' };
  if (/^(muta|mutar|desmuta|desmutar) (o )?(microfone|mic)$/.test(t)) return { action: 'call', arg: 'mute' };
  if (/^(liga|desliga|ativa|desativa) (a )?camera$/.test(t)) return { action: 'call', arg: 'video' };
  if (/^compartilha(r)? (a )?tela$/.test(t)) return { action: 'call', arg: 'share' };
  if ((m = t.match(/^(toca|tocar|coloca|colocar|poe|bota|play) (.+?)( no (spotify|youtube))?$/))) return { action: 'play_query', arg: m[2], where: m[4] || '' };
  if ((m = t.match(/^(abr[ea]|abrir) (o |a )?(whatsapp|zap|teams)$/))) return { action: 'open_chat', arg: /teams/.test(m[3]) ? 'teams' : 'whatsapp' };
  if ((m = t.match(/^(conecta|conectar|liga|ligar)( o| a| no| na)? (fone|airpods?|caixa|bluetooth)?\s*(.*)$/)) && (m[4] || m[3])) {
    if (/^bluetooth$/.test(m[3] || '') && !m[4]) return { action: 'bt_radio', arg: 'on' };
    return { action: 'bt_connect', arg: (m[4] || m[3]).trim() };
  }
  if ((m = t.match(/^(desconecta|desconectar)( o| a)? (.+)$/))) return { action: 'bt_disconnect', arg: m[3] };
  if (/^(desliga|desligar) (o )?bluetooth$/.test(t)) return { action: 'bt_radio', arg: 'off' };
  if ((m = t.match(/^(abr[ea]|abrir|inicia|iniciar|executa) (o |a )?(.+)$/))) return { action: 'open_app', arg: m[3] };
  if (/(clima|previsao|vai chover|temperatura|como esta o tempo|tempo hoje)/.test(t)) return { action: 'weather' };
  if (/^(que horas|quantas horas|horas sao)/.test(t)) return { action: 'say', arg: `São ${hhmm()}.` };
  if (/(bateria|carga)/.test(t) && battery) return { action: 'say', arg: `A bateria está em ${Math.round(battery.level * 100)}%${battery.charging ? ', carregando' : ''}.` };
  if ((m = t.match(/^(pesquisa|pesquisar|procura|procurar|busca|buscar|google|pesquise) (sobre |por )?(.+)$/))) return { action: 'search', arg: m[3] };
  if ((m = raw.match(/^\s*(manda|mande|envia|envie)\s+(pro|para o|no)\s+celular:?\s+(.+)$/i))) return { action: 'phone', arg: m[3] };
  if (/^(nao perturbe|silencia|silenciar)/.test(t)) return { action: 'dnd', arg: true };
  if (/^(mensagens|notificacoes|o que chegou)/.test(t)) return { action: 'tab', arg: 'notif' };
  return null;
}
async function aiParse(text) {
  const r = await jarvis.aiJson([
    {
      role: 'system',
      content: 'Você é o roteador de comandos do Jarvis, assistente no PC do usuário. Responda SOMENTE um JSON {"action": "...", "arg": "...", "reply": "..."} com action entre: '
        + 'media (arg: play|pause|toggle|next|prev|volup|voldown|mute), play_query (arg: música/artista; campo extra "where": spotify|youtube), '
        + 'open_app (arg: nome do app), open_chat (arg: whatsapp|teams), open_url (arg: URL completa), weather, call (arg: mute|video|share|leave), '
        + 'search (arg: termos, para fatos atuais/notícias/preços), phone (arg: texto para enviar ao celular), '
        + 'bt_connect / bt_disconnect (arg: nome do dispositivo), bt_radio (arg: on|off), '
        + 'ask (pergunta geral ou conversa: coloque a resposta curta em "reply"). '
        + `Apps disponíveis: ${apps.map((a) => a.name).join(', ') || 'nenhum'}. Bluetooth pareados: ${(bt?.devices || []).map((d) => d.name).join(', ') || 'desconhecido'}.`,
    },
    { role: 'user', content: text },
  ]);
  if (!r.ok) return { action: 'search', arg: text };
  try { return JSON.parse(r.data.replace(/^```(json)?|```$/g, '').trim()); } catch { return { action: 'ask', reply: r.data }; }
}
async function runCommand(text, { spoken = false, forceBot = false, remote = false } = {}) {
  text = text.trim();
  if (!text) return '';
  let said = '';
  const say = (msg) => { said = msg; if (spoken && cfg.voice.speak) voice.speak(msg); return msg; };
  if (forceBot) { const a = await askBot(text); if (a) say(a); return said; }
  let act = quickParse(text);
  if (!act && (spoken || remote)) act = await aiParse(text);
  if (!act) { await doSearch(text); return 'Pesquisa aberta no PC.'; }
  switch (act.action) {
    case 'media': jarvis.media(act.arg); say({ pause: 'Pausado.', play: 'Tocando.', next: 'Próxima.', prev: 'Voltando.', volup: 'Volume aumentado.', voldown: 'Volume diminuído.', mute: 'Som alternado.' }[act.arg] || 'Ok.'); break;
    case 'call': if (inCall()) { await callAction(act.arg); say('Feito.'); } else say('Você não está em uma chamada.'); break;
    case 'play_query': playSearch(act.arg, act.where); say(`Procurando ${act.arg}.`); break;
    case 'open_chat': openChat(act.arg); say(`Abrindo ${act.arg === 'teams' ? 'o Teams' : 'o WhatsApp'}.`); break;
    case 'open_url': jarvis.openExternal(act.arg); say('Abrindo.'); break;
    case 'open_app': {
      const a = findApp(act.arg || '');
      if (a) { await jarvis.launchApp(a.id); say(`Abrindo ${a.name}.`); collapse(); }
      else say(`Não encontrei ${act.arg}. Importe o atalho na aba Apps.`);
      break;
    }
    case 'weather': await loadWeather(); if (!remote) expand('weather'); say(weatherSentence()); break;
    case 'search': { const s = await doSearch(act.arg || text); if (s) say(s); else said = 'Pesquisa aberta no PC.'; break; }
    case 'phone': { const r = await jarvis.sendToPhone(act.arg); say(r.ok ? 'Enviado para o celular.' : 'Não consegui enviar.'); break; }
    case 'bt_radio': await jarvis.btRadio(act.arg === 'on'); say(act.arg === 'on' ? 'Bluetooth ligado.' : 'Bluetooth desligado.'); setTimeout(loadBt, 800); break;
    case 'bt_connect': case 'bt_disconnect': {
      if (!bt) { const r = await jarvis.btList(); if (r.ok) bt = r.data; }
      const d = findBt(act.arg || '');
      if (!d) { say(`Não achei ${act.arg} nos pareados.`); break; }
      const connect = act.action === 'bt_connect';
      showActivity({ glyph: btGlyph(d.name), title: `${connect ? 'Conectando' : 'Desconectando'} ${d.name}` }, 3000);
      const ok = await btSet(d.address, connect);
      say(ok ? `${d.name} ${connect ? 'conectado' : 'desconectado'}.` : `Abri o painel do ${SYS} para concluir.`);
      break;
    }
    case 'dnd': cfg = await jarvis.saveConfig({ ntfy: { dnd: !!act.arg } }); $('#dnd').checked = !!act.arg; say('Não perturbe ativado.'); break;
    case 'tab': expand(act.arg); say('Aberto.'); break;
    case 'say': if (!remote) showActivity({ glyph: 'info', title: act.arg }); say(act.arg); break;
    default: {
      if (act.reply) {
        botHistory.push({ role: 'user', content: text }, { role: 'assistant', content: act.reply });
        renderBot();
        if (!remote && state !== 'expanded') showActivity({ glyph: 'bot', app: 'Jarvis', title: act.reply, onClick: () => expand('bot') }, 7000);
        say(act.reply);
      } else if (remote) { const r = await jarvis.ai([SYSTEM(), { role: 'user', content: text }]); say(r.ok ? r.data : r.error); }
      else { const a = await askBot(text); if (a) say(a); }
    }
  }
  return said;
}
$('#cmdForm').addEventListener('submit', (e) => e.preventDefault());
$('#cmd').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const t = $('#cmd').value; $('#cmd').value = '';
  runCommand(t, { forceBot: e.ctrlKey });
});
jarvis.onRemoteCommand(async ({ id, text }) => {
  let reply = 'Feito.';
  try { reply = (await runCommand(text, { remote: true })) || 'Feito.'; } catch (e) { reply = e.message; }
  jarvis.remoteReply(id, reply);
});

// ---------------------------------------------------------------- voz
let listening = false, ptt = null, wakeLoopOn = false;
function waveUpdate(l) {
  const w = $('#wave'); if (!w) return;
  [...w.children].forEach((b, i) => { b.style.height = Math.min(26, 4 + l * 600 * (0.5 + Math.abs(Math.sin(Date.now() / 120 + i)))) + 'px'; });
}
async function transcribe(rec) {
  const r = await jarvis.transcribe(rec.buffer, rec.mime);
  if (!r.ok) { showActivity({ glyph: 'warn', title: 'Voz', body: r.error, onClick: () => expand('settings') }, 7000); return null; }
  return r.data;
}
async function pushToTalk() {
  if (ptt) { ptt.cancelled = true; return; }
  speechSynthesis.cancel();
  ptt = {}; listening = true;
  $('#micBtn').classList.add('live');
  showActivity({ glyph: 'mic', title: 'Ouvindo', body: 'Fale seu comando', wave: true }, 0);
  try {
    const rec = await voice.listenOnce({ waitMs: 6000, onLevel: waveUpdate, signal: ptt });
    if (!rec) { endActivity(); return; }
    showActivity({ glyph: 'mic', title: 'Entendendo…' }, 0);
    const text = await transcribe(rec);
    if (!text) return;
    showActivity({ glyph: 'mic', title: `“${text}”` }, 3000);
    await runCommand(text, { spoken: true });
  } catch (e) {
    showActivity({ glyph: 'mic', title: 'Microfone indisponível', body: e.message }, 5000);
  } finally { ptt = null; listening = false; $('#micBtn').classList.remove('live'); }
}
$('#micBtn').addEventListener('click', pushToTalk);
jarvis.onPushToTalk(pushToTalk);
async function wakeLoop() {
  if (wakeLoopOn) return;
  wakeLoopOn = true;
  while (cfg?.voice.wakeWord) {
    if (ptt || speechSynthesis.speaking || inCall()) { await sleep(800); continue; }
    try {
      const sig = {};
      const stop = setInterval(() => { if (ptt || !cfg.voice.wakeWord || inCall()) sig.cancelled = true; }, 200);
      const rec = await voice.listenOnce({ waitMs: Infinity, silenceMs: 900, maxMs: 12000, threshold: 0.025, signal: sig });
      clearInterval(stop);
      if (!rec) continue;
      const text = await transcribe(rec);
      const m = text && text.match(/^\W*(?:ok|ei|hey|e aí)?\W*(jarvis|jarbas|djarvis|jarves)\b[\s,.!?:-]*(.*)$/i);
      if (!m) continue;
      if (m[2].trim()) { showActivity({ glyph: 'mic', title: `“${m[2].trim()}”` }, 3000); await runCommand(m[2], { spoken: true }); }
      else { if (cfg.voice.speak) voice.speak('Sim?'); await sleep(600); await pushToTalk(); }
    } catch (e) { showActivity({ glyph: 'mic', title: 'Modo sempre ouvindo pausado', body: e.message }, 5000); break; }
  }
  wakeLoopOn = false;
}

// ---------------------------------------------------------------- sobre este PC
let sys = null, sysSlow = null, live = null, liveT = null;
const gb = (v) => (v == null ? '—' : `${String(v).replace('.', ',')} GB`);
const fmtUptime = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${m} min`; };
const yes = (v) => (v == null ? 'não disponível' : v ? 'Sim' : 'Não');

async function loadAbout(force) {
  if (force) { await jarvis.sysRefresh(); sys = sysSlow = null; renderAbout(); }
  startLive();
  // as duas coletas rodam em paralelo; a rápida aparece primeiro
  const slow = sysSlow ? null : jarvis.sysInfo('slow').then((r) => { if (r.ok) { sysSlow = r.data; renderAbout(); } });
  if (!sys) {
    const r = await jarvis.sysInfo('fast');
    if (!r.ok) { $('#aboutModel').textContent = 'Não consegui ler a máquina'; $('#aboutSub').textContent = r.error; return; }
    sys = r.data; renderAbout();
  }
  await slow;
}
let temps = null, tempsTick = 0;
const GROUP_NAME = { cpu: 'Processador', gpu: 'Placa de vídeo', disk: 'SSD', board: 'Sensor da placa' };
/** A temperatura que importa: processador > placa de vídeo > sensor da placa. */
function mainTemp() {
  const s = temps?.sensors || [];
  for (const g of ['cpu', 'gpu', 'board']) {
    const list = s.filter((x) => x.group === g);
    if (list.length) { const top = list.reduce((a, b) => (b.c > a.c ? b : a)); return { c: top.c, group: g, name: top.name }; }
  }
  return null;
}
async function pollTemps() {
  const r = await jarvis.sysTemps();
  const sig = (t) => (t?.sensors || []).map((x) => x.name).join('|') + (t ? '#' : '');
  const before = sig(temps);
  temps = r.ok ? r.data : { source: '', sensors: [] };
  renderMeters();
  if (sys && sig(temps) !== before) renderAbout(); // lista de sensores mudou: redesenha a ficha
}
function startLive() {
  clearInterval(liveT);
  tempsTick = 0;
  const poll = async () => {
    if (currentTab !== 'about' || state !== 'expanded') return clearInterval(liveT);
    if (tempsTick++ % 3 === 0) pollTemps();
    live = await jarvis.sysLive(); renderMeters();
  };
  poll(); liveT = setInterval(poll, 2000);
}

function meter({ label, value, unit = '%', pct, sub, alert }) {
  const p = Math.max(0, Math.min(100, pct ?? 0));
  return `<div class="meter ${alert ? 'alert' : ''}">
    <div class="meter-top"><span class="meter-label">${esc(label)}</span>
      ${alert ? `<span class="status-tag" title="${esc(alert)}">${icon('warn')}</span>` : ''}</div>
    <div class="meter-value">${value == null ? '—' : esc(value)}<small>${value == null ? '' : esc(unit)}</small></div>
    <div class="meter-track" role="meter" aria-valuenow="${Math.round(p)}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(label)}"><div style="width:${p}%"></div></div>
    <div class="meter-sub">${alert ? `<b class="meter-alert">${esc(alert)}</b> · ` : ''}${esc(sub || '')}</div></div>`;
}
function renderMeters() {
  if (!sys && !live) return;
  const c = sys?.volumes?.find((v) => v.letter === 'C:' || v.letter === '/') || sys?.volumes?.[0];
  const usedC = c ? c.sizeGB - c.freeGB : null;
  const cPct = c ? (usedC / c.sizeGB) * 100 : null;
  const bh = sysSlow?.batteryHealth;
  const memUsed = live ? (live.memTotal - live.memFree) / 1024 ** 3 : null;
  const memTot = live ? live.memTotal / 1024 ** 3 : null;
  $('#meters').innerHTML = [
    meter({ label: 'Processador', value: live?.cpu, pct: live?.cpu, sub: live ? `${(live.mhz / 1000).toFixed(1).replace('.', ',')} GHz · ${sys?.cpu?.threads ?? '?'} threads` : '' }),
    meter({ label: 'Memória', value: memUsed == null ? null : memUsed.toFixed(1).replace('.', ','), unit: ` / ${Math.round(memTot)} GB`, pct: memUsed / memTot * 100, sub: memUsed == null ? '' : `${Math.round(memUsed / memTot * 100)}% em uso`, alert: memUsed / memTot > 0.9 ? 'Quase cheia' : '' }),
    meter({ label: `Disco ${c?.letter || ''}`, value: cPct == null ? null : Math.round(cPct), pct: cPct, sub: c ? `${gb(c.freeGB)} livres de ${gb(Math.round(c.sizeGB))}` : '', alert: c && c.freeGB / c.sizeGB < 0.1 ? 'Pouco espaço' : '' }),
    (() => {
      const t = mainTemp();
      if (!temps) return meter({ label: 'Temperatura', value: null, pct: 0, sub: 'lendo os sensores…' });
      if (!t) return meter({ label: 'Temperatura', value: null, pct: 0, sub: IS_WIN && !sys?.isAdmin ? 'precisa de administrador' : 'sem sensor disponível' });
      return meter({ label: 'Temperatura', value: Math.round(t.c), unit: ' °C', pct: t.c, sub: t.group === 'board' ? 'sensor da placa' : GROUP_NAME[t.group].toLowerCase(),
        alert: t.c >= 90 ? 'Muito quente' : t.c >= 80 ? 'Quente' : '' });
    })(),
    sys?.battery || bh ? meter({ label: 'Bateria (saúde)', value: bh?.health, pct: bh?.health, sub: bh ? `${(bh.fullmWh / 1000).toFixed(1).replace('.', ',')} de ${(bh.designmWh / 1000).toFixed(0)} Wh originais` : 'calculando…', alert: bh && bh.health < 40 ? 'Trocar' : bh && bh.health < 70 ? 'Desgastada' : '' })
      : meter({ label: 'Ligado há', value: live ? fmtUptime(live.uptime) : null, unit: '', pct: 0, sub: 'desde o último boot' }),
  ].join('');
}

function aboutSections() {
  if (!sys) return [];
  const s = sys, sl = sysSlow || {};
  const nets = (s.network?.adapters || []).filter((n) => !n.virtual);
  const vnets = (s.network?.adapters || []).filter((n) => n.virtual);
  const bh = sl.batteryHealth;
  return [
    ['Sistema', [
      [IS_WIN ? 'Windows' : 'Sistema', s.os?.name?.replace('Microsoft ', '')], ['Versão', `${s.os?.version || ''} · ${IS_WIN ? 'build' : 'kernel'} ${s.os?.build}`], ['Arquitetura', s.os?.arch],
      ['Nome do PC', s.device?.name], ['Usuário', s.device?.user], ['Grupo/domínio', s.device?.domain],
      ['Instalado em', s.os?.installed], ['Último boot', s.os?.lastBoot], ['Última atualização', sl.lastUpdate || (sysSlow ? '—' : '…')],
      ['Idioma / fuso', `${s.os?.locale} · ${s.os?.timezone}`],
    ]],
    ['Processador', [
      ['Modelo', s.cpu?.name], ['Núcleos / threads', `${s.cpu?.cores} núcleos · ${s.cpu?.threads} threads`],
      ['Clock máximo', s.cpu?.maxMHz ? `${(s.cpu.maxMHz / 1000).toFixed(2).replace('.', ',')} GHz` : null],
      ['Cache L2 / L3', `${s.cpu?.l2KB ?? '?'} KB · ${s.cpu?.l3KB ? (s.cpu.l3KB / 1024).toFixed(0) + ' MB' : '?'}`], ['Soquete', s.cpu?.socket],
    ]],
    ['Memória', [
      ['Total', `${gb(s.memory?.totalGB)}${s.memory?.type ? ' ' + s.memory.type : ''}`], ['Pentes', `${s.memory?.slotsUsed} em uso`],
      ...(s.memory?.modules || []).map((m) => [m.slot, `${gb(m.sizeGB)} · ${m.speed} MHz · ${m.part || m.maker || ''}`]),
    ]],
    ['Vídeo e telas', [
      ...(s.gpus || []).map((g) => [g.name, `${g.vramGB ? gb(g.vramGB) + ' · ' : ''}driver ${g.driver} (${g.driverDate || '?'})`]),
      ...(s.displays || []).map((d, i) => [`Tela ${i + 1}${d.primary ? ' (principal)' : ''}${d.internal ? ' · interna' : ''}`, `${d.size} · ${d.hz} Hz · escala ${d.scale}`]),
    ]],
    ['Armazenamento', [
      ...(sl.disks || []).map((d) => [d.name, `${d.type || ''} ${d.bus ? '· ' + d.bus : ''} · ${gb(Math.round(d.sizeGB))} · ${d.health === 'Healthy' ? 'saudável' : d.health}`]),
      ...(s.volumes || []).map((v) => [`Unidade ${v.letter}${v.label ? ' ' + v.label : ''}`, `${gb(v.freeGB)} livres de ${gb(Math.round(v.sizeGB))} · ${v.fs}`]),
      ...(sysSlow ? [] : [['Discos físicos', '…']]),
    ]],
    ['Rede', [
      ['Wi-Fi', s.network?.ssid ? `${s.network.ssid}${s.network.signal ? ' · sinal ' + s.network.signal : ''}` : 'desconectado'],
      ...nets.flatMap((n) => [[n.name, `${n.ipv4 || 'sem IP'}${n.speed ? ' · ' + n.speed : ''}`], [`MAC (${n.name})`, n.mac], ...(n.gateway ? [['Gateway', n.gateway]] : []), ...(n.dns?.length ? [['DNS', n.dns.join(', ')]] : [])]),
      ['IP público', s.publicIp ? `${s.publicIp.ip}` : 'offline'], ['Provedor', s.publicIp?.isp], ['Localização do IP', s.publicIp?.place],
      ...(vnets.length ? [['Adaptadores virtuais', vnets.map((n) => n.name).join(', ')]] : []),
    ]],
    ...(s.battery || bh ? [['Bateria', [
      ['Carga agora', battery ? `${Math.round(battery.level * 100)}%${battery.charging ? ' · carregando' : ''}` : `${s.battery?.charge}%`],
      ['Estado', s.battery?.status], ['Saúde', bh ? `${bh.health}% da capacidade original` : '…'],
      ['Capacidade', bh ? `${(bh.fullmWh / 1000).toFixed(1).replace('.', ',')} Wh de ${(bh.designmWh / 1000).toFixed(1).replace('.', ',')} Wh` : '…'],
      ['Ciclos', bh?.cycles || 'não informado'], ['Modelo', `${bh?.id || s.battery?.name || ''} ${bh?.maker ? '· ' + bh.maker : ''}`], ['Química', bh?.chemistry],
    ]]] : []),
    ['Placa-mãe e BIOS', [
      ['Fabricante / modelo', `${s.device?.maker} ${s.device?.model}`], ['Tipo', s.device?.type], ['Número de série', s.device?.serial],
      ['Placa-mãe', `${s.board?.maker} ${s.board?.product}`], ['BIOS', `${s.board?.bios} (${s.board?.biosDate})`], ['UUID', s.device?.uuid],
    ]],
    ['Segurança', !IS_WIN ? [
      ['Jarvis como root', s.isAdmin ? 'Sim' : 'Não'],
      ['TPM', s.security?.tpm ? 'Presente' : 'não encontrado'],
      ['Secure Boot', s.security?.secureBoot == null ? 'não disponível' : s.security.secureBoot ? 'Ligado' : 'Desligado'],
    ] : [
      ['Jarvis como administrador', s.isAdmin ? 'Sim' : 'Não'], ['Antivírus', (s.security?.antivirus || []).join(', ') || 'nenhum'],
      ['TPM', s.isAdmin ? `${yes(s.security?.tpm)}${s.security?.tpm ? (s.security.tpmReady ? ' · pronto' : ' · não pronto') : ''}` : 'requer administrador'],
      ['Secure Boot', s.security?.secureBoot == null ? (s.isAdmin ? 'não suportado (BIOS legado)' : 'requer administrador') : s.security.secureBoot ? 'Ligado' : 'Desligado'],
      ['BitLocker', sl.bitlocker ? (sl.bitlocker.length ? sl.bitlocker.map((b) => `${b.letter} ${b.on ? 'protegido' : 'desligado'}`).join(', ') : 'nenhuma unidade') : s.isAdmin ? '…' : 'requer administrador'],
    ]],
    ...(temps?.sensors?.length ? [['Temperaturas', temps.sensors.map((x) => [x.group === 'cpu' && x.name !== 'Processador' ? `Processador · ${x.name}` : x.name, `${String(x.c).replace('.', ',')} °C`])]] : []),
    ['Mais memória em uso agora', (s.topProcesses || []).map((p) => [p.name, `${p.memMB.toLocaleString('pt-BR')} MB`])],
    ['Jarvis', [
      ['Versão', s.app?.jarvis], ['Electron / Chrome', `${s.app?.electron} / ${s.app?.chrome}`], ['Executável', s.app?.path],
    ]],
  ];
}
function insights() {
  if (!sys) return [];
  const out = [];
  const bh = sysSlow?.batteryHealth;
  if (bh?.health != null && bh.health < 40) out.push(['warn', `A bateria guarda só ${bh.health}% da carga original (${(bh.fullmWh / 1000).toFixed(1).replace('.', ',')} de ${(bh.designmWh / 1000).toFixed(0)} Wh). Ela dura pouco fora da tomada — vale trocar (modelo ${bh.id}).`]);
  const c = sys.volumes?.find((v) => v.letter === 'C:' || v.letter === '/');
  if (c && c.freeGB / c.sizeGB < 0.1) out.push(['warn', `O disco ${c.letter} está com ${gb(c.freeGB)} livres (${Math.round(c.freeGB / c.sizeGB * 100)}%). Abaixo de 10% o ${SYS} fica lento e as atualizações podem falhar.`]);
  if (sysSlow?.disks?.some((d) => d.health && d.health !== 'Healthy')) out.push(['warn', 'Um disco está reportando problema de saúde. Faça backup.']);
  const t = mainTemp();
  if (t && t.c >= 90) out.push(['warn', `${GROUP_NAME[t.group]} a ${Math.round(t.c)} °C. Está muito quente: confira se as saídas de ar estão livres e se a ventoinha está girando.`]);
  if (IS_WIN && temps && !temps.sensors.some((x) => x.group === 'cpu')) out.push(['info', 'O Windows só mostra o sensor da placa. Para ver a temperatura do processador, de cada núcleo e do SSD, deixe o LibreHardwareMonitor (grátis) aberto: o Jarvis lê os sensores dele.']);
  if (!sys.isAdmin && IS_WIN) out.push(['info', 'Abra o Jarvis como administrador para ver TPM, Secure Boot e BitLocker.']);
  return out;
}
const reportText = () => `Relatório da máquina — ${sys?.device?.name} — ${new Date().toLocaleString('pt-BR')}\n\n`
  + aboutSections().map(([t, rows]) => `== ${t} ==\n` + rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}: ${v}`).join('\n')).join('\n\n')
  + (insights().length ? '\n\n== Avisos ==\n' + insights().map(([, t]) => '• ' + t).join('\n') : '');
const reportHtml = () => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório — ${esc(sys?.device?.name)}</title>
<style>body{font-family:"Segoe UI",system-ui,sans-serif;background:#0b0b0e;color:#eee;max-width:980px;margin:40px auto;padding:0 20px}
h1{font-weight:600;margin:0}p.s{color:#8d8d99;margin:4px 0 24px}.g{display:grid;grid-template-columns:1fr 1fr;gap:14px}
section{background:#141418;border-radius:14px;padding:14px 16px}h2{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#4cc2ff;margin:0 0 8px}
table{width:100%;border-collapse:collapse;font-size:13px}td{padding:4px 0;border-bottom:1px solid #222;vertical-align:top}td:first-child{color:#8d8d99;width:42%;padding-right:10px}
.w{background:#2a1d0b;border-radius:12px;padding:10px 14px;margin-bottom:10px;color:#ffd08a}@media print{body{background:#fff;color:#000}section{background:#f4f4f6}}</style></head><body>
<h1>${esc(sys?.device?.maker)} ${esc(sys?.device?.model)}</h1><p class="s">${esc(sys?.device?.name)} · ${esc(sys?.os?.name)} · gerado pelo Jarvis em ${new Date().toLocaleString('pt-BR')}</p>
${insights().filter(([k]) => k === 'warn').map(([, t]) => `<div class="w">Atenção: ${esc(t)}</div>`).join('')}
<div class="g">${aboutSections().map(([t, rows]) => `<section><h2>${esc(t)}</h2><table>${rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table></section>`).join('')}</div></body></html>`;

function renderAbout() {
  if (!sys) {
    $('#aboutModel').textContent = 'Lendo a máquina…'; $('#aboutSub').textContent = ''; $('#specs').innerHTML = ''; $('#insights').innerHTML = '';
    $('#meters').innerHTML = ''; return;
  }
  $('#aboutModel').textContent = `${sys.device.maker.replace(/,?\s*(Inc\.?|Corporation|Corp\.?|Co\.,? Ltd\.?|Ltd\.?)$/i, '')} ${sys.device.model}`;
  $('#aboutSub').textContent = `${sys.device.name} · ${sys.os.name.replace('Microsoft ', '')} ${sys.os.version} · ${sys.cpu.name.replace(/\(R\)|\(TM\)|CPU /g, '').replace(/\s+/g, ' ')}`;
  $('#adminBadge').innerHTML = sys.isAdmin ? `<span class="admin-badge on">${icon('shield')}Administrador</span>` : '<span class="admin-badge">Usuário comum</span>';
  renderMeters();
  $('#insights').innerHTML = insights().map(([k, t]) => `<div class="insight ${k}">${k === 'warn' ? icon('warn') : icon('info')}<span>${esc(t)}</span></div>`).join('');
  $('#specs').innerHTML = aboutSections().map(([t, rows]) => `<div class="spec"><h3>${esc(t)}</h3>
    ${rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<div class="spec-row"><span>${esc(k)}</span><b data-copy="${esc(v)}" title="Clique para copiar">${esc(v)}</b></div>`).join('')}</div>`).join('');
}
$('#specs').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]'); if (!b) return;
  await jarvis.copy(b.dataset.copy);
  b.classList.add('copied'); setTimeout(() => b.classList.remove('copied'), 900);
});
$('#aboutRefresh').addEventListener('click', () => loadAbout(true));
$('#aboutCopy').addEventListener('click', async (e) => { await jarvis.copy(reportText()); e.target.textContent = 'Copiado'; setTimeout(() => { e.target.textContent = 'Copiar tudo'; }, 1500); });
$('#aboutExport').addEventListener('click', async () => { pinned = true; if (sys) await jarvis.sysExport({ text: reportText(), html: reportHtml() }); });


// ---------------------------------------------------------------- ajustes
const KEY_PROVIDERS = ['groq', 'gemini', 'openrouter', 'xai', 'openai'];
function fillSettings() {
  const f = $('#settingsForm');
  $('#provSel').innerHTML = Object.entries(cfg.providers).map(([id, p]) => `<option value="${id}">${esc(p.name)}</option>`).join('');
  $('#keyFields').innerHTML = KEY_PROVIDERS.map((p) => `<label>${esc(cfg.providers[p].name)}
      <input type="password" data-key="${p}" placeholder="${cfg.hasKey[p] ? 'Salva. Deixe vazio para manter' : 'Cole a chave aqui'}">
      <a data-url="${esc(cfg.providers[p].keyUrl)}">Pegar chave</a></label>`).join('');
  for (const el of f.elements) {
    if (!el.name) continue;
    const v = el.name.split('.').reduce((o, k) => o?.[k], cfg);
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? '';
  }
}
$('#provSel').addEventListener('change', (e) => {
  const p = cfg.providers[e.target.value], f = $('#settingsForm');
  if (p.baseUrl) f.elements['ai.baseUrl'].value = p.baseUrl;
  if (p.model) f.elements['ai.model'].value = p.model;
});
$('#settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const patch = { keys: {} };
  for (const el of e.target.elements) {
    if (el.dataset.key && el.value.trim()) patch.keys[el.dataset.key] = el.value.trim();
    if (!el.name) continue;
    const path = el.name.split('.');
    let o = patch;
    path.slice(0, -1).forEach((k) => { o = o[k] = o[k] || {}; });
    o[path.at(-1)] = el.type === 'checkbox' ? el.checked : el.value.trim();
  }
  cfg = await jarvis.saveConfig(patch);
  fillSettings(); applyConfig();
  weather = null; loadWeather(true);
  $('#saveMsg').textContent = 'Salvo';
  setTimeout(() => { $('#saveMsg').textContent = ''; }, 2000);
});
$('#quitBtn').addEventListener('click', () => jarvis.quit());
function applyConfig() {
  $('#dnd').checked = !!cfg.ntfy.dnd;
  renderBotWho();
  if (cfg.voice.wakeWord) wakeLoop();
}

// ---------------------------------------------------------------- início
(async () => {
  paintIcons();
  cfg = await jarvis.getConfig();
  apps = cfg.apps || [];
  applyConfig();
  selectChat('whatsapp');
  renderApps(); renderNotifs(); renderMusic(); renderBot(); initMusicSearch();
  mini = !!cfg.ui?.mini; renderMiniBtn(); if (mini) { winW = winH = 0; setState('mini'); }
  showTab('home');
  tick();
  loadWeather();
  loadBt();
  loadServiceIcons();
  setInterval(loadBt, 60000);
  setTimeout(probeCall, 4000);
  // só na primeira vez: a IA já funciona sem conta; entrar numa conta grátis tira o limite
  if (!localStorage.getItem('welcomed') && cfg.ai.provider === 'free') {
    localStorage.setItem('welcomed', '1');
    setTimeout(() => showActivity({ glyph: 'info', title: 'Olá, sou o Jarvis', body: 'Clique para conhecer o bot de IA. Ele já funciona; entrar numa conta grátis tira o limite.', onClick: () => { pinned = true; expand('bot'); showBotConnect(true); } }, 8000), 1500);
  }
})();
