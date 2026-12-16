/* Carteira, bolsa, moedas e agenda: aba Carteira e bolsa, faixa da tela inicial e compromissos do dia. */

// ---------------------------------------------------------------- dinheiro
const CUR = { BRL: 'R$ ', USD: 'US$ ', EUR: '€ ', GBP: '£ ' };
const br = (v, d) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
function money(v, q) {
  if (v == null) return '—';
  const dec = !q.currency && Math.abs(v) >= 1000 ? 0 : q.type === 'Moeda' && v < 100 ? 3 : 2;
  return (v < 0 ? '−' : '') + (CUR[q.currency] ?? (q.currency ? q.currency + ' ' : '')) + br(Math.abs(v), dec);
}

// ---------------------------------------------------------------- carteira (Cakto, Kiwify, Asaas, Stripe…)
let wallet = [], walletAt = 0, walletRun = null, hideMoney = localStorage.getItem('hideMoney') === '1';
const cash = (v, cur = 'BRL') => (hideMoney ? '••••••' : money(v, { currency: cur }));
function loadWallet(force) {
  const on = accts.some((a) => a.api);
  if (!on || (!force && Date.now() - walletAt < 120000)) { if (!on) wallet = []; renderWallet(); return Promise.resolve(); }
  return (walletRun ||= (async () => {
    const r = await jarvis.walletRead();
    if (r.ok) { const old = Object.fromEntries(wallet.map((w) => [w.id, w])); wallet = r.data.map((w) => (w.error && old[w.id]?.available != null ? { ...old[w.id], stale: w.error } : w)); walletAt = Date.now(); }
    renderWallet();
  })().finally(() => { walletRun = null; }));
}
/** Soma só o que está em real; outras moedas aparecem no próprio cartão. */
function walletSum() {
  const ok = wallet.filter((w) => w.available != null && w.currency === 'BRL');
  const days = ok.filter((w) => w.today);
  return ok.length ? { available: ok.reduce((t, w) => t + w.available, 0), pending: ok.reduce((t, w) => t + (w.pending || 0), 0), count: days.reduce((t, w) => t + w.today.count, 0), hasToday: days.length > 0 } : null;
}
function renderWallet() {
  const list = groupOf('money'), by = Object.fromEntries(wallet.map((w) => [w.id, w])), sum = walletSum();
  $('#eyeBtn').innerHTML = icon(hideMoney ? 'eyeOff' : 'eye'); $('#eyeBtn').title = hideMoney ? 'Mostrar valores' : 'Esconder valores'; $('#eyeBtn').hidden = !wallet.length;
  $('#walletSum').innerHTML = sum ? `<div class="w-total"><span>Disponível para saque</span><b>${cash(sum.available)}</b></div><div class="w-total sub"><span>A liberar</span><b>${cash(sum.pending)}</b></div>${sum.hasToday ? `<div class="w-total sub"><span>Vendas hoje</span><b>${sum.count}</b></div>` : ''}` : '';
  $('#walletCards').innerHTML = list.map((a) => {
    const w = by[a.id], c = CATALOG[a.svc];
    const body = w?.available != null ? `<b>${cash(w.available, w.currency)}</b><small>${[w.pending ? `${cash(w.pending, w.currency)} a liberar` : '', w.today ? `hoje: ${w.today.count} ${w.today.count === 1 ? 'venda' : 'vendas'}${w.today.count ? `, ${cash(w.today.total, w.currency)} ${w.today.kind}` : ''}` : '', w.stale ? 'valor anterior; não consegui atualizar' : ''].filter(Boolean).join(' · ') || 'disponível'}</small>`
      : w?.error ? `<small class="err">${esc(w.error)}</small>` : a.api ? '<small>Carregando…</small>' : `<small>${c.api ? 'Conecte a chave para ver o saldo aqui' : 'Abrir painel'}</small>`;
    return `<button type="button" class="w-card" data-w="${esc(a.id)}" data-setup="${(c.api && !a.api) || (w?.error && w.available == null) ? 1 : ''}"><span class="w-hd">${svcImg(a.svc, a.name)}<span class="nm">${esc(a.name)}</span></span>${body}</button>`;
  }).join('') + `<button type="button" class="w-card add" data-wadd>${icon('plus')}<span>${list.length ? 'Adicionar plataforma' : 'Adicionar Cakto, Hotmart, Kiwify, Mercado Pago e outras'}</span></button>`;
  renderMarketHome();
}
$('#eyeBtn').addEventListener('click', () => { hideMoney = !hideMoney; localStorage.setItem('hideMoney', hideMoney ? '1' : '0'); renderWallet(); });
$('#walletCards').addEventListener('click', (e) => {
  if (e.target.closest('[data-wadd]')) { acctForm.money = { add: true }; return openAcct('money', ''); }
  const b = e.target.closest('[data-w]'); if (!b) return;
  acctForm.money = b.dataset.setup ? { edit: b.dataset.w } : null; openAcct('money', b.dataset.w);
});

// ---------------------------------------------------------------- bolsa
let quotes = [], quotesAt = 0, quotesRun = null, mkSel = '', mkRange = '1d', mkChart = null, mkSeq = 0, mkFind = [], mkT = 0;
const UP = '<svg class="dir" viewBox="0 0 10 10"><path d="M5 1.5l4 7H1z"/></svg>', DOWN = '<svg class="dir" viewBox="0 0 10 10"><path d="M5 8.5l-4-7h8z"/></svg>';
const pctTxt = (p) => br(Math.abs(p), 2) + '%';
const delta = (q) => { const z = Math.abs(q.pct) < 0.005, up = q.pct > 0; return `<span class="delta ${z ? '' : up ? 'up' : 'down'}" title="${z ? 'Estável' : up ? 'Em alta' : 'Em queda'}">${z ? '' : up ? UP : DOWN}${pctTxt(q.pct)}</span>`; };
function spark(q, w = 64, h = 22) {
  const p = q.points || []; if (p.length < 2) return '';
  const ys = p.map((x) => x[1]), lo = Math.min(...ys), hi = Math.max(...ys);
  const pt = p.map(([, v], i) => [2 + (w - 6) * i / (p.length - 1), h - 3 - (h - 6) * (v - lo) / (hi - lo || 1)]), e = pt[pt.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pt.map((x) => x.map((n) => n.toFixed(1)).join(',')).join(' ')}"/><circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="2"/></svg>`;
}
function loadMarket(force) {
  if (!force && quotes.length && Date.now() - quotesAt < 60000) { renderMarket(); if (currentTab === 'market' && !mkChart) loadChart(); return Promise.resolve(); }
  return (quotesRun ||= (async () => {
    const r = await jarvis.marketQuotes();
    // falhou agora mas já tinha valor: mantém o último, sem piscar
    if (r.ok) { const old = Object.fromEntries(quotes.map((q) => [q.symbol, q])); quotes = r.data.map((q) => (q.error && old[q.symbol]?.price ? old[q.symbol] : q)); quotesAt = Date.now(); }
    renderMarket();
    if (currentTab === 'market') loadChart();
  })().finally(() => { quotesRun = null; }));
}
setInterval(() => { if (state === 'expanded' && (currentTab === 'home' || currentTab === 'market')) { loadMarket(); loadWallet(); } }, 30000);
function renderMarketHome() {
  const ok = quotes.filter((q) => q.price != null), sum = walletSum();
  $('#homeMarket').innerHTML = (sum ? `<button type="button" class="tick wal" data-wallet><span class="l">Disponível para saque</span><span class="v">${cash(sum.available)}</span><span class="b"><span class="muted">${sum.hasToday ? `${sum.count} ${sum.count === 1 ? 'venda' : 'vendas'} hoje` : `${cash(sum.pending)} a liberar`}</span></span></button>` : '')
    + (ok.length ? ok.slice(0, sum ? 5 : 6).map((q) => `<button type="button" class="tick" data-mk="${esc(q.symbol)}"><span class="l">${esc(q.name.length > 18 ? q.code : q.name)}</span><span class="v">${money(q.price, q)}</span><span class="b">${delta(q)}${spark(q)}</span></button>`).join('')
      : `<span class="muted tick">${quotesAt ? 'Cotações indisponíveis agora.' : 'Carregando cotações…'}</span>`);
}
function renderMarket() {
  renderMarketHome();
  if (!quotes.some((q) => q.symbol === mkSel)) mkSel = quotes[0]?.symbol || '';
  $('#mkList').innerHTML = quotes.map((q) => `<div class="mk-row ${q.symbol === mkSel ? 'on' : ''}"><button type="button" class="mk-pick" data-mk="${esc(q.symbol)}"><span class="txt"><span class="t">${esc(q.name)}</span><span class="s">${esc([q.code !== q.name && !/[\^=]/.test(q.code) ? q.code : '', q.type].filter(Boolean).join(' · '))}</span></span>${q.price == null ? `<span class="muted">${esc(q.error || '—')}</span>` : `${spark(q, 52)}<span class="n"><span>${money(q.price, q)}</span>${delta(q)}</span>`}</button><button type="button" class="mk-x" data-mkx="${esc(q.symbol)}" title="Tirar da lista">${icon('close')}</button></div>`).join('') || '<div class="empty">Busque uma ação, moeda ou índice acima.</div>';
  $('#mkAt').textContent = quotesAt ? `Atualizado às ${hm(quotesAt)} · Yahoo Finance, com até 15 min de atraso` : '';
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-wallet]')) { sel.money = ''; acctForm.money = null; return showTab('market'); }
  const b = e.target.closest('[data-mk]'); if (!b) return;
  mkSel = b.dataset.mk; renderMarket();
  if (currentTab !== 'market') { sel.money = ''; acctForm.money = null; showTab('market'); }
  loadChart();
});
$('#mkList').addEventListener('click', async (e) => {
  const x = e.target.closest('[data-mkx]'); if (!x) return;
  quotes = quotes.filter((q) => q.symbol !== x.dataset.mkx);
  await jarvis.marketSet(quotes.map((q) => q.symbol)); renderMarket(); loadChart();
});
$('#mkQ').addEventListener('input', () => { clearTimeout(mkT); mkT = setTimeout(findSymbol, 320); });
async function findSymbol() {
  const q = $('#mkQ').value.trim(), box = $('#mkFind');
  if (!q) { box.hidden = true; mkFind = []; return; }
  const r = await jarvis.marketSearch(q);
  if ($('#mkQ').value.trim() !== q) return;
  mkFind = r.ok ? r.data : [];
  box.hidden = false;
  box.innerHTML = mkFind.map((x, i) => `<button type="button" data-add="${i}"><b>${esc(x.symbol.replace(/\.SA$/, ''))}</b><span>${esc(x.name)}</span><small>${esc([x.type, x.exchange].filter(Boolean).join(' · '))}</small></button>`).join('') || `<div class="empty">${esc(r.ok ? 'Nada encontrado.' : r.error)}</div>`;
}
async function addSymbol(i) {
  const x = mkFind[i]; if (!x) return;
  $('#mkQ').value = ''; $('#mkFind').hidden = true; mkFind = [];
  await jarvis.marketSet([x.symbol, ...quotes.map((q) => q.symbol).filter((s) => s !== x.symbol)]);
  mkSel = x.symbol; quotes.unshift({ symbol: x.symbol, name: x.name, code: x.symbol, error: '…' });
  await loadMarket(true);
}
$('#mkFind').addEventListener('click', (e) => { const b = e.target.closest('[data-add]'); if (b) addSymbol(+b.dataset.add); });
$('#mkForm').addEventListener('submit', async (e) => { e.preventDefault(); clearTimeout(mkT); await findSymbol(); addSymbol(0); });
$('#mkRange').addEventListener('click', (e) => { const b = e.target.closest('[data-range]'); if (b) { mkRange = b.dataset.range; loadChart(); } });

async function loadChart() {
  $$('#mkRange button').forEach((b) => b.classList.toggle('on', b.dataset.range === mkRange));
  if (!mkSel) { for (const s of ['#mkChart', '#mkHead', '#mkStats']) $(s).innerHTML = ''; return; }
  const seq = ++mkSeq; $('#mkChart').classList.add('busy');
  const r = await jarvis.marketChart(mkSel, mkRange);
  if (seq !== mkSeq) return;
  $('#mkChart').classList.remove('busy');
  if (!r.ok) { mkChart = null; $('#mkChart').innerHTML = `<div class="empty">${esc(r.error)}</div>`; return; }
  mkChart = r.data; drawChart();
}
const RANGE_TXT = { '1d': 'hoje', '5d': 'em 5 dias', '1mo': 'em 1 mês', '6mo': 'em 6 meses', '1y': 'em 1 ano' };
/** Marcas redondas no eixo. */
function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, mag = 10 ** Math.floor(Math.log10(raw)), k = [1, 2, 2.5, 5, 10].find((x) => x * mag >= raw), st = k * mag, out = [];
  for (let i = Math.ceil(lo / st); i * st <= hi; i++) out.push(i * st);
  return { out, dec: Math.max(0, -Math.floor(Math.log10(st) + 1e-9) + (k === 2.5 ? 1 : 0)) };
}
function tLabel(t, full) {
  const day = { day: '2-digit', month: 'short' }, time = { hour: '2-digit', minute: '2-digit' };
  const o = mkChart.range === '1d' ? time : mkChart.range === '5d' && full ? { ...day, ...time } : mkChart.range === '1y' ? (full ? { ...day, year: 'numeric' } : { month: 'short', year: '2-digit' }) : day;
  return new Date(t).toLocaleString('pt-BR', o).replace(/\./g, '');
}
function drawChart() {
  const q = mkChart, box = $('#mkChart'); if (!q || !box.clientWidth) return;
  $('#mkHead').innerHTML = `<div class="mk-name"><h2>${esc(q.name)}</h2><span class="muted">${esc([q.code !== q.name && !/[\^=]/.test(q.code) ? q.code : '', q.type].filter(Boolean).join(' · '))}</span></div><div class="mk-price">${money(q.price, q)}</div><div class="mk-var">${delta(q)}<span class="muted">${RANGE_TXT[q.range]}</span></div>`;
  $('#mkStats').innerHTML = [['Mínima do dia', q.low], ['Máxima do dia', q.high], ['Mínima em 1 ano', q.yearLow], ['Máxima em 1 ano', q.yearHigh]].map(([l, v]) => `<div><span>${l}</span><b>${money(v, q)}</b></div>`).join('');
  const p = q.points; if (p.length < 2) { box.innerHTML = '<div class="empty">Sem negociação nesse período.</div>'; return; }
  const W = box.clientWidth, H = box.clientHeight, R = 70, B = 22, T = 10, last = p.length - 1;
  // linha do fechamento anterior só no gráfico do dia, que é com o que a variação compara
  const ref = q.range === '1d' && q.base ? q.base : null;
  const ys = p.map((x) => x[1]).concat(ref ?? []), min = Math.min(...ys), max = Math.max(...ys), pad = (max - min) * 0.08 || max * 0.01 || 1, lo = min - pad, hi = max + pad;
  // eixo por posição: noites e fins de semana sem pregão não viram buracos
  const X = (i) => 4 + (W - R - 10) * i / last, Y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const line = p.map((d, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(d[1]).toFixed(1)}`).join('');
  const tk = ticks(lo, hi), xs = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * last)))];
  box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(q.name)} ${RANGE_TXT[q.range]}: de ${money(p[0][1], q)} a ${money(p[last][1], q)}" tabindex="0">
    ${tk.out.map((v) => `<line class="grid" x1="0" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${W - R + 8}" y="${(Y(v) + 4).toFixed(1)}">${br(v, tk.dec)}</text>`).join('')}
    ${xs.map((i, k) => `<text x="${X(i).toFixed(1)}" y="${H - 5}" text-anchor="${k === 0 ? 'start' : k === xs.length - 1 ? 'end' : 'middle'}">${tLabel(p[i][0])}</text>`).join('')}
    <path class="area" d="${line}L${X(last).toFixed(1)} ${H - B}L${X(0)} ${H - B}Z"/>
    ${ref ? `<line class="ref" x1="0" x2="${W - R}" y1="${Y(ref).toFixed(1)}" y2="${Y(ref).toFixed(1)}"/>` : ''}
    <path class="line" d="${line}"/><circle class="dot" cx="${X(last).toFixed(1)}" cy="${Y(p[last][1]).toFixed(1)}" r="4"/>
    <g class="cross" visibility="hidden"><line y1="${T}" y2="${H - B}"/><circle class="dot" r="4"/></g></svg><div class="tip" hidden><b></b><span></span></div>`;
  $('#mkRef').innerHTML = ref ? `<i></i>Fechamento anterior: ${money(ref, q)}` : '';
  const svgEl = $('svg', box), cross = $('.cross', box), tip = $('.tip', box);
  let at = last;
  const show = (i) => {
    at = Math.min(last, Math.max(0, i)); const x = X(at), y = Y(p[at][1]);
    cross.setAttribute('visibility', 'visible');
    $('line', cross).setAttribute('x1', x); $('line', cross).setAttribute('x2', x);
    $('circle', cross).setAttribute('cx', x); $('circle', cross).setAttribute('cy', y);
    tip.hidden = false; $('b', tip).textContent = money(p[at][1], q); $('span', tip).textContent = tLabel(p[at][0], true);
    tip.style.left = Math.min(W - R - tip.offsetWidth, Math.max(0, x - tip.offsetWidth / 2)) + 'px';
    tip.style.top = (y - tip.offsetHeight - 12 < 0 ? y + 14 : y - tip.offsetHeight - 12) + 'px';
  };
  const hide = () => { cross.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svgEl.addEventListener('pointermove', (e) => show(Math.round((e.clientX - svgEl.getBoundingClientRect().left - 4) / (W - R - 10) * last)));
  svgEl.addEventListener('pointerleave', hide); svgEl.addEventListener('blur', hide);
  svgEl.addEventListener('focus', () => { if (svgEl.matches(':focus-visible')) show(last); });
  svgEl.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(at + (e.key === 'ArrowLeft' ? -1 : 1)); } });
}
let mkSize = '';
new ResizeObserver(() => { const b = $('#mkChart'), s = b.clientWidth + 'x' + b.clientHeight; if (s !== mkSize && b.clientWidth) { mkSize = s; drawChart(); } }).observe($('#mkChart'));
function marketSentence() {
  const ok = quotes.filter((q) => q.price != null).slice(0, 4);
  return ok.length ? ok.map((q) => `${q.name} ${money(q.price, q)}, ${q.pct >= 0 ? 'alta' : 'queda'} de ${pctTxt(q.pct)}`).join('. ') + '.' : 'Não consegui as cotações agora.';
}

// ---------------------------------------------------------------- compromissos
let events = [], agendaErr = [], agendaAt = 0;
const reminded = new Set();
const dayKey = (t) => new Date(t).toDateString();
function hm(t) { return new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
async function loadAgenda(force) {
  if (!cfg) return;
  if (!cfg.calendars.length) { events = []; agendaErr = []; }
  else if (force || Date.now() - agendaAt > 5 * 60000) {
    const r = await jarvis.agendaEvents(14, force);
    if (r.ok) { events = r.data.events; agendaErr = r.data.errors; agendaAt = Date.now(); } else agendaErr = [r.error];
  }
  renderAgenda();
}
setInterval(() => loadAgenda(), 5 * 60000);
function eventRow(ev) {
  const now = Date.now(), live = !ev.allDay && ev.start <= now && ev.end > now, past = !ev.allDay && ev.end <= now;
  return `<div class="ev ${live ? 'live' : past ? 'past' : ''}"><div class="h">${ev.allDay ? 'Dia todo' : `${hm(ev.start)}<small>${hm(ev.end)}</small>`}</div><div class="txt"><div class="t">${esc(ev.title)}</div><div class="s">${esc([live ? 'Agora' : '', ev.location, cfg.calendars.length > 1 ? ev.cal : ''].filter(Boolean).join(' · '))}</div></div>${ev.link && !past ? `<button type="button" class="btn small ${live ? 'primary' : ''}" data-meet="${esc(ev.link)}">Entrar</button>` : ''}</div>`;
}
/** Compromissos do dia, contando os que atravessam vários dias. */
function onDay(d) { const a = new Date(d).setHours(0, 0, 0, 0), b = a + 86400000; return events.filter((ev) => ev.start < b && (ev.end > a || ev.start >= a)); }
function renderAgenda() {
  const today = onDay(Date.now()), left = today.filter((ev) => ev.allDay || ev.end > Date.now());
  const next = events.filter((ev) => ev.start > Date.now() && dayKey(ev.start) !== dayKey(Date.now())).sort((a, b) => a.start - b.start)[0];
  $('#homeAgenda').innerHTML = !cfg.calendars.length
    ? `<div class="blank">${icon('calendar')}<p>Os compromissos do dia, de todas as suas agendas, aparecem aqui.</p><button type="button" class="btn small" data-ics>Conectar agenda</button></div>`
    : (left.map(eventRow).join('') || `<div class="blank">${icon('check')}<p>${today.length ? 'Nada mais por hoje.' : 'Nenhum compromisso hoje.'}</p></div>`)
      + (next && left.length < 4 ? `<div class="next">Depois: ${esc(next.title)}, ${esc(new Date(next.start).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''))}${next.allDay ? '' : ' às ' + hm(next.start)}</div>` : '');
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return d.getTime(); }).map((d) => [d, onDay(d)]).filter(([, l]) => l.length);
  $('#icsList').innerHTML = days.map(([d, l]) => `<h3>${dayKey(d) === dayKey(Date.now()) ? 'Hoje' : esc(new Date(d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>${l.map(eventRow).join('')}`).join('')
    || `<div class="empty">${cfg.calendars.length ? 'Nenhum compromisso nas próximas duas semanas.' : 'Conecte a primeira agenda ao lado.'}</div>`;
  $('#icsCals').innerHTML = cfg.calendars.map((c) => `<div class="item"><div class="src">${icon('calendar')}</div><div class="txt"><div class="t1">${esc(c.name)}</div></div><button type="button" class="btn ghost small" data-icsx="${esc(c.id)}">Remover</button></div>`).join('');
  $('#icsErr').textContent = agendaErr.join(' ');
}
document.addEventListener('click', async (e) => {
  const m = e.target.closest('[data-meet]'); if (m) return joinMeeting(m.dataset.meet);
  if (e.target.closest('[data-ics]')) { mailView = 'ics'; acctForm.mail = null; return showTab('mail'); }
  const x = e.target.closest('[data-icsx]'); if (x) { cfg = await jarvis.agendaRemove(x.dataset.icsx); await loadAgenda(true); }
});
function joinMeeting(url) {
  const t = accts.find((a) => a.svc === 'teams');
  if (/\/\/teams\./i.test(url) && t) { openChat(t.id); if (wvReady[t.id]) wv[t.id].loadURL(url).catch(() => {}); else wv[t.id].src = url; } else webOpen(url);
}
$('#icsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = $('button', f); b.disabled = true; b.textContent = 'Conectando…'; $('#icsErr').textContent = '';
  const r = await jarvis.agendaAdd(f.elements.name.value, f.elements.url.value);
  b.disabled = false; b.textContent = 'Conectar';
  if (!r.ok) { $('#icsErr').textContent = r.error; return; }
  f.reset(); cfg = r.data; await loadAgenda(true);
});
// lembrete 10 minutos antes
setInterval(() => {
  const now = Date.now();
  for (const ev of events) {
    if (ev.allDay || reminded.has(ev.id) || ev.start < now || ev.start - now > 10 * 60000) continue;
    reminded.add(ev.id);
    if (cfg?.ntfy.dnd) continue;
    const min = Math.max(1, Math.round((ev.start - now) / 60000));
    showActivity({ glyph: 'calendar', app: ev.cal, title: ev.title, body: `Começa em ${min} min${ev.link ? ' · clique para entrar' : ''}`, onClick: () => (ev.link ? joinMeeting(ev.link) : expand('home')) }, 12000);
  }
}, 20000);
function agendaSentence() {
  if (!cfg.calendars.length) return 'Nenhuma agenda conectada ainda. Conecte em E-mail e agenda.';
  const l = onDay(Date.now()).filter((ev) => ev.allDay || ev.end > Date.now());
  return l.length ? `Você tem ${l.length} ${l.length === 1 ? 'compromisso' : 'compromissos'} hoje: ${l.slice(0, 4).map((ev) => (ev.allDay ? ev.title : `${ev.title} às ${hm(ev.start)}`)).join('; ')}.` : 'Você não tem mais compromissos hoje.';
}
