/* Sites que vivem dentro do Jarvis: conversas, e-mails, agendas, plataformas, IAs, navegador e player de música.
   Usa as funções e o estado de renderer.js (os scripts dividem o mesmo escopo). */

const WEB_PART = 'persist:social';
const svcImg = (k, name) => (svc[k] ? `<img class="svc" src="${esc(svc[k])}" alt="">` : CATALOG[k]?.custom ? `<span class="svc-l">${icon(k === 'webmail' ? 'mail' : 'web')}</span>` : `<span class="svc-l">${letter(name)}</span>`);
const fillRow = (el, html) => { if (el.__html !== html) { el.__html = html; el.innerHTML = html; } };

// ---------------------------------------------------------------- onde cada página aparece
// Todas as páginas ficam num lugar só (fora das abas), para não recarregar ao trocar de aba.
const guestHost = $('#guestHost');
const wv = {}, wvReady = {}; // por conta
let guestFull = null;
const GUEST_CSS = '::-webkit-scrollbar { width: 9px; height: 9px; } ::-webkit-scrollbar-thumb { background: rgba(128,128,128,.4); border-radius: 5px; border: 2px solid transparent; background-clip: padding-box; } ::-webkit-scrollbar-track { background: transparent; }';
function makeGuest(part, url, { autoplay, doc } = {}) {
  const el = document.createElement('webview');
  el.setAttribute('partition', part);
  el.setAttribute('allowpopups', '');
  if (doc) el.setAttribute('plugins', ''); // leitor de PDF
  if (autoplay) el.setAttribute('webpreferences', 'autoplayPolicy=no-user-gesture-required');
  el.src = url;
  el.addEventListener('dom-ready', () => el.insertCSS(GUEST_CSS).catch(() => {}));
  for (const ev of ['dom-ready', 'did-navigate']) el.addEventListener(ev, () => applyZoom(el, true)); // o Chromium volta a 100% quando o site muda
  el.addEventListener('enter-html-full-screen', () => { guestFull = el; placeChat(); });
  el.addEventListener('leave-html-full-screen', () => { guestFull = null; placeChat(); });
  guestHost.append(el);
  return el;
}
// ---- tamanho da página: acompanha a largura do painel, e o zoom escolhido vale por cima
const FIT_W = 1280, ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
let zooms = {}; try { zooms = JSON.parse(localStorage.getItem('zooms') || '{}'); } catch { /* começa vazio */ }
/** Guarda por conta, por IA ou por site (no navegador). */
function zoomKey(el) {
  const a = Object.keys(wv).find((k) => wv[k] === el); if (a) return 'a:' + a;
  const ai = Object.keys(aiWv).find((k) => aiWv[k] === el); if (ai) return 'ai:' + ai;
  const t = webTabs.find((x) => x.el === el); let u = t?.url || ''; try { u = el.getURL() || u; } catch { /* carregando */ }
  if (t) { try { return 'h:' + (new URL(u).hostname || 'doc'); } catch { return 'h:doc'; } }
  return 'p:' + el.getAttribute('partition');
}
const zoomOf = (el) => zooms[zoomKey(el)] || 1;
/** Sites de computador são desenhados para ~1280 px: no painel menor, a página encolhe inteira em vez de cortar. */
function fitOf(el) {
  const t = webTabs.find((x) => x.el === el), wide = t ? !t.doc : accts.some((a) => wv[a.id] === el && CATALOG[a.svc].group === 'money');
  return wide ? Math.max(0.6, Math.min(1, guestHost.offsetWidth / FIT_W)) : 1;
}
function applyZoom(el, again) {
  if (!el) return; const z = Math.max(0.3, Math.round(fitOf(el) * zoomOf(el) * 100) / 100);
  if (!again && el.__z === z) return;
  try { el.setZoomFactor(z); el.__z = z; } catch { /* ainda sem página: o dom-ready aplica */ }
}
let zoomT = 0;
function zoomBy(dir) {
  const el = state === 'expanded' && currentGuest()?.[0]; if (!el) return;
  const cur = zoomOf(el), k = zoomKey(el), priv = webTabs.some((t) => t.el === el && WEB_MODES[t.mode]?.private);
  const z = !dir ? 1 : dir > 0 ? ZOOMS.find((x) => x > cur + 0.01) || 3 : [...ZOOMS].reverse().find((x) => x < cur - 0.01) || 0.5;
  if (z === 1) delete zooms[k]; else zooms[k] = z;
  if (!priv) localStorage.setItem('zooms', JSON.stringify(zooms)); // aba privada não deixa o endereço guardado
  applyZoom(el); renderZoom();
  if (currentTab !== 'web') { $('#zoomTip').textContent = `Zoom ${Math.round(z * 100)}%`; $('#zoomTip').hidden = false; clearTimeout(zoomT); zoomT = setTimeout(() => { $('#zoomTip').hidden = true; }, 1100); }
}
function renderZoom() { const el = activeWeb()?.el; $('#zoomPct').textContent = Math.round((el ? zoomOf(el) : 1) * 100) + '%'; $$('#webZoom button').forEach((b) => { b.disabled = !el; }); }
$('#webZoom').addEventListener('click', (e) => { const b = e.target.closest('[data-zoom]'); if (b) zoomBy(+b.dataset.zoom); });
jarvis.onZoom(zoomBy);
/** Página e espaço da aba atual; null quando a aba mostra conteúdo do próprio Jarvis. */
function currentGuest() {
  const g = GROUP_OF_TAB[currentTab];
  if (g) return acctForm[g] || (g === 'mail' && mailView === 'ics') ? null : [wv[sel[g]], $(`#${g}Slot`)];
  if (currentTab === 'bot') return aiSel === 'jarvis' ? null : [aiWv[aiSel], $('#aiSlot')];
  if (currentTab === 'web') return torWait(activeWeb()) ? null : [activeWeb()?.el, $('#webSlot')];
  if (currentTab === 'notes') return noteGuest();
  if (currentTab === 'music' && playerOpen) return [playerEl, $('#playerSlot')];
  return null;
}
function placeChat() {
  const g = state === 'expanded' ? currentGuest() : null, el = g?.[0];
  guestHost.classList.toggle('on', !!el);
  $$('webview', guestHost).forEach((w) => w.classList.toggle('on', w === el));
  if (!el) return;
  requestAnimationFrame(() => {
    const full = guestFull === el, r = (full ? $('#island') : g[1]).getBoundingClientRect(), main = $('#main').getBoundingClientRect();
    guestHost.classList.toggle('full', full);
    if (r.width > 0) Object.assign(guestHost.style, { left: r.left - main.left + 'px', top: r.top - main.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    applyZoom(el);
  });
}
['#chatSlot', '#mailSlot', '#moneySlot', '#aiSlot', '#webSlot', '#playerSlot', '#noteSlot'].forEach((s) => new ResizeObserver(placeChat).observe($(s)));
function onGuestTab(id) {
  const g = GROUP_OF_TAB[id];
  if (g) openAcct(g, sel[g]);
  if (id === 'bot') selectAi(aiSel);
  if (id === 'notes') openNotes();
  $('#webTabs').hidden = id !== 'web';
  if (id === 'web') renderWeb();
}

// ---------------------------------------------------------------- contas (conversas, e-mails e plataformas)
const GROUP_OF_TAB = { chat: 'chat', mail: 'mail', market: 'money' };
const TAB_OF_GROUP = { chat: 'chat', mail: 'mail', money: 'market' };
const GROUPS = ['chat', 'mail', 'money'];
const sel = { chat: localStorage.getItem('sel.chat') || 'whatsapp', mail: localStorage.getItem('sel.mail') || '', money: '' };
const acctForm = { chat: null, mail: null, money: null }; // null | {add:true, svc} | {edit:id}
let mailView = 'mail'; // mail | cal | ics
const groupOf = (g) => accts.filter((a) => CATALOG[a.svc]?.group === g);
const wvLoggedOnce = {};
function loadAcct(a) {
  if (wv[a.id]) return wv[a.id];
  const el = makeGuest(a.part, a.url || CATALOG[a.svc].url);
  wv[a.id] = el;
  el.addEventListener('dom-ready', () => { wvReady[a.id] = true; applyAttendant(a.id); if (LOGGED_PROBE[a.svc]) setTimeout(() => probeLogged(a.id).then(renderSegs), 4000); });
  el.addEventListener('page-title-updated', (e) => {
    if (CATALOG[a.svc].group === 'money') return;
    const m = e.title.match(/\(([\d.,]+)\)/);
    const had = unread[a.id]; unread[a.id] = m ? +m[1].replace(/[.,]/g, '') : 0;
    if (had != null && unread[a.id] > had) onUnreadUp(a);
    renderSegs(); renderCompact(); renderInbox();
  });
  if (!a.used) { a.used = true; jarvis.updateAccount(a.id, { used: true }); renderInbox(); } // da próxima vez já abre sozinho, para avisar das mensagens
  return el;
}
function openAcct(group, id) {
  const list = groupOf(group), a = list.find((x) => x.id === id) || (group === 'money' ? null : list[0]);
  sel[group] = a?.id || '';
  if (a) {
    localStorage.setItem('sel.' + group, a.id);
    if (!(group === 'mail' && mailView === 'ics')) {
      const c = CATALOG[a.svc], fresh = !wv[a.id], el = loadAcct(a);
      if (group === 'mail' && c.cal) {
        if (mailView !== 'cal' && mailView !== 'mail') mailView = 'mail';
        // e-mail e agenda são a mesma conta: só troca o endereço
        if (fresh) { el.__view = 'mail'; }
        if (el.__view !== mailView && !(el.__view === undefined && mailView === 'mail')) {
          const url = mailView === 'cal' ? c.cal : c.url;
          if (wvReady[a.id]) el.loadURL(url).catch(() => {}); else el.src = url;
        }
        el.__view = mailView;
      } else if (group === 'mail' && mailView === 'cal') mailView = 'mail';
      if (currentTab === TAB_OF_GROUP[group] && !acctForm[group]) setTimeout(() => el.focus(), 60);
    }
  } else if (group === 'mail' && mailView !== 'ics') acctForm.mail = acctForm.mail || { add: true };
  renderSegs(); renderForms(); placeChat();
}
function renderSegs() {
  if (segDrag) return; // não redesenha embaixo do dedo
  for (const g of GROUPS) {
    const own = g === 'mail' && mailView === 'ics';
    fillRow($(`#${g}Seg`), (g === 'money' ? `<button type="button" data-acct="" class="${!sel.money && !acctForm.money ? 'on' : ''}">${icon('market')}<span class="nm">Resumo</span></button>` : '')
      + groupOf(g).map((a) => `<button type="button" data-acct="${esc(a.id)}" class="${a.id === sel[g] && !own && !acctForm[g]?.add ? 'on' : ''}">${svcImg(a.svc, a.name)}<span class="nm">${esc(a.name)}</span>${unread[a.id] ? `<span class="count">${unread[a.id] > 99 ? '99+' : unread[a.id]}</span>` : ''}</button>`).join(''));
    $(`#${g}Edit`).hidden = $(`#${g}Reload`).hidden = !acct(sel[g]) || own;
  }
  const a = acct(sel.mail);
  fillRow($('#mailViews'), [['mail', 'mail', 'E-mail'], ['cal', 'calendar', 'Agenda'], ['ics', 'list', 'Compromissos']]
    .filter(([v]) => v === 'ics' || (a && (v === 'mail' || CATALOG[a.svc].cal)))
    .map(([v, ic, l]) => `<button type="button" data-view="${v}" class="${mailView === v && !(acctForm.mail && v !== 'ics') ? 'on' : ''}">${icon(ic)}${l}</button>`).join(''));
  const w = acct(sel.chat);
  $('#chatHint').textContent = !w || acctForm.chat ? '' : w.attendant ? `Atendente: ${w.attendant}` : wvLogged[w.id] ? '' : CATALOG[w.svc].hint || '';
}
// ---- arrastar para os lados muda a ordem (ou Ctrl+Shift+setas no teclado)
var segDrag = null;
function sortable(box, item, done) {
  const near = (b, dir) => { const n = dir < 0 ? b.previousElementSibling : b.nextElementSibling; return n?.matches(item) ? n : null; };
  const swap = (b, n, dir) => {
    const was = n.getBoundingClientRect().left; if (dir < 0) n.before(b); else n.after(b);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) n.animate([{ transform: `translateX(${was - n.getBoundingClientRect().left}px)` }, { transform: 'none' }], { duration: 150, easing: 'ease-out' });
  };
  const mid = (n) => { let x = n.offsetLeft - box.offsetLeft; if (n.offsetParent === box) x = n.offsetLeft; return box.getBoundingClientRect().left - box.scrollLeft + x + n.offsetWidth / 2; }; // sem contar a animação
  box.addEventListener('dragstart', (e) => e.preventDefault()); // a logo é uma imagem: sem isso o Windows arrasta a figura
  box.addEventListener('pointerdown', (e) => {
    const b = e.target.closest(item); if (!b || e.button) return;
    box.__d = { b, x: e.clientX, grab: e.clientX - b.getBoundingClientRect().left };
  });
  box.addEventListener('pointermove', (e) => {
    const d = box.__d; if (!d) return;
    if (!segDrag) {
      if (Math.abs(e.clientX - d.x) < 6) return;
      if (!d.b.isConnected) d.b = $$(item, box).find((x) => (x.dataset.acct ?? x.dataset.wt) === (d.b.dataset.acct ?? d.b.dataset.wt)); // redesenhou entre apertar e mover
      if (!d.b) { box.__d = null; return; }
      segDrag = d; box.setPointerCapture(e.pointerId); box.classList.add('sorting'); d.b.classList.add('drag');
    }
    const r = box.getBoundingClientRect(); if (e.clientX > r.right - 24) box.scrollLeft += 10; else if (e.clientX < r.left + 24) box.scrollLeft -= 10;
    const bw = d.b.offsetWidth, left = Math.max(r.left, Math.min(r.right - bw, e.clientX - d.grab));
    for (const dir of [-1, 1]) for (let n; (n = near(d.b, dir)) && (dir < 0 ? left < mid(n) : left + bw > mid(n));) swap(d.b, n, dir);
    d.b.style.transform = ''; d.b.style.transform = `translateX(${left - d.b.getBoundingClientRect().left}px)`;
  });
  const end = () => {
    const d = box.__d, moved = segDrag; box.__d = null; segDrag = null; if (!moved) return;
    d.b.style.transform = ''; d.b.classList.remove('drag'); box.classList.remove('sorting'); box.__html = null;
    box.__skip = true; setTimeout(() => { box.__skip = false; }, 0); done();
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('click', (e) => { if (box.__skip) { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // soltar não é clicar
  box.addEventListener('keydown', (e) => {
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key], b = e.target.closest(item); if (!dir || !b || !e.ctrlKey || !e.shiftKey) return;
    e.preventDefault(); const n = near(b, dir); if (n) { swap(b, n, dir); box.__html = null; done(b.dataset.acct); }
  });
}
for (const g of GROUPS) {
  sortable($(`#${g}Seg`), '[data-acct]:not([data-acct=""])', async (focus) => {
    const ids = $$('[data-acct]', $(`#${g}Seg`)).map((x) => x.dataset.acct).filter(Boolean), next = ids.map(acct); let i = 0;
    accts = accts.map((a) => (ids.includes(a.id) ? next[i++] : a)); // já fica na ordem nova, sem piscar
    setAccts(await jarvis.orderAccounts(ids));
    if (focus) $$('[data-acct]', $(`#${g}Seg`)).find((x) => x.dataset.acct === focus)?.focus();
  });
  $(`#${g}Seg`).addEventListener('click', (e) => {
    const b = e.target.closest('[data-acct]'); if (!b) return;
    acctForm[g] = null; if (g === 'mail' && mailView === 'ics') mailView = 'mail';
    openAcct(g, b.dataset.acct); if (g === 'money' && !b.dataset.acct) { loadMarket(); loadWallet(); }
  });
  $(`#${g}Add`).innerHTML = icon('plus'); $(`#${g}Edit`).innerHTML = icon('edit'); $(`#${g}Reload`).innerHTML = icon('refresh');
  $(`#${g}Add`).addEventListener('click', () => { acctForm[g] = acctForm[g]?.add ? null : { add: true }; if (g === 'mail' && mailView === 'ics') mailView = 'mail'; openAcct(g, sel[g]); });
  $(`#${g}Edit`).addEventListener('click', () => { acctForm[g] = acctForm[g]?.edit ? null : { edit: sel[g] }; openAcct(g, sel[g]); });
  $(`#${g}Reload`).addEventListener('click', () => wv[sel[g]]?.reload());
}
$('#mailViews').addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]'); if (!b) return;
  mailView = b.dataset.view; acctForm.mail = null;
  if (mailView === 'ics') loadAgenda();
  openAcct('mail', sel.mail);
});

// ---- adicionar e editar conta
const FORM_TXT = {
  chat: ['Adicionar conversa', 'Pode repetir o serviço: cada conta tem o próprio login, então dá para usar vários WhatsApps ao mesmo tempo.'],
  mail: ['Adicionar e-mail e agenda', 'Adicione quantas contas quiser, pessoais e da empresa. Cada uma tem o próprio login, e a agenda vem junto com o e-mail.'],
  money: ['Adicionar plataforma', 'O painel abre aqui dentro, com o seu login. Nas que têm leitura de saldo, o valor também aparece no resumo e na tela inicial.'],
};
function renderForms() {
  for (const g of GROUPS) {
    const box = $(`#${g}Form`), f = acctForm[g];
    box.hidden = !f;
    $(`#${g}Slot`).hidden = !!f || !acct(sel[g]) || (g === 'mail' && mailView === 'ics');
    if (g === 'mail') $('#icsView').hidden = mailView !== 'ics' || !!f;
    if (g === 'money') $('#mkView').hidden = !!f || !!acct(sel.money);
    const key = JSON.stringify(f);
    if (box.__key === key) continue;
    box.__key = key;
    if (!f) { box.innerHTML = ''; continue; }
    if (f.add) renderAddForm(g, box, f); else renderEditForm(g, box, acct(f.edit));
  }
}
const ATT_FIELD = (v) => `<label>Nome do atendente (opcional)<input name="attendant" maxlength="40" value="${esc(v)}" placeholder="ex.: Maria">
  <small>Cada mensagem sai com o nome em negrito na primeira linha, como <b>Maria:</b>. Deixe vazio para não usar.</small></label>`;
function credFields(svcName, has) {
  const c = CATALOG[svcName]?.api; if (!c) return '';
  return `<div class="api-box"><b>Mostrar saldo${c.sales ? ' e vendas' : ''} no resumo${has ? ': conectado' : ' (opcional)'}</b><small>${c.help} <a data-url="${esc(c.url)}">Abrir a página da chave</a></small>
    ${c.fields.map(([n, l]) => `<label>${l}<input name="cred.${n}" type="password" autocomplete="off" spellcheck="false" placeholder="${has ? 'Salvo. Deixe vazio para manter' : ''}"></label>`).join('')}</div>`;
}
const credsOf = (v) => { const c = Object.fromEntries(Object.entries(v).filter(([k, x]) => k.startsWith('cred.') && x.trim()).map(([k, x]) => [k.slice(5), x.trim()])); return Object.keys(c).length ? c : null; };
function renderAddForm(g, box, f) {
  const opts = Object.entries(CATALOG).filter(([, c]) => c.group === g), c = CATALOG[f.svc];
  box.innerHTML = `<h2>${FORM_TXT[g][0]}</h2><p>${FORM_TXT[g][1]}</p>
    <div class="svc-grid">${opts.map(([k, o]) => `<button type="button" class="svc-card ${f.svc === k ? 'on' : ''}" data-svc-pick="${k}">${svcImg(k, o.name)}<span><b>${esc(o.name)}</b>${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</span></button>`).join('')}</div>
    ${c ? `<form class="acct-fields">
      ${c.custom ? `<label>Endereço do site<input name="url" placeholder="${g === 'mail' ? 'webmail.suaempresa.com.br' : 'app.plataforma.com.br'}" required></label>` : ''}
      <label>Nome na barra<input name="name" maxlength="30" placeholder="${g === 'chat' ? 'ex.: Loja' : g === 'mail' ? 'ex.: Trabalho' : esc(c.name)}"></label>
      ${f.svc === 'whatsapp' ? ATT_FIELD('') : ''}
      <div class="row"><button class="btn primary" type="submit">Adicionar</button><button class="btn ghost" type="button" data-cancel>Cancelar</button><span class="err" role="alert"></span></div>
    </form>` : ''}`;
  $$('[data-svc-pick]', box).forEach((b) => b.addEventListener('click', () => { acctForm[g] = { add: true, svc: b.dataset.svcPick }; renderForms(); $('input', box)?.focus(); }));
  $('[data-cancel]', box)?.addEventListener('click', () => { acctForm[g] = null; openAcct(g, sel[g]); });
  $('form', box)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const r = await jarvis.addAccount({ svc: f.svc, name: v.name, url: v.url });
    if (!r.ok) { $('.err', box).textContent = r.error; return; }
    if (v.attendant) r.data.config = await jarvis.updateAccount(r.data.id, { attendant: v.attendant });
    setAccts(r.data.config);
    // plataforma com leitura de saldo: já mostra onde colar a chave
    acctForm[g] = c.api ? { edit: r.data.id } : null;
    mailView = 'mail'; openAcct(g, r.data.id);
  });
}
function renderEditForm(g, box, a) {
  if (!a) { acctForm[g] = null; box.innerHTML = ''; box.hidden = true; return; }
  box.innerHTML = `<h2>${svcImg(a.svc, a.name)}${esc(a.name)}</h2>
    <form class="acct-fields"><label>Nome na barra<input name="name" maxlength="30" value="${esc(a.name)}"></label>
      ${a.svc === 'whatsapp' ? ATT_FIELD(a.attendant || '') : ''}${credFields(a.svc, a.api)}
      <div class="row"><button class="btn primary" type="submit">Salvar</button><button class="btn ghost" type="button" data-cancel>${a.api || !CATALOG[a.svc].api ? 'Cancelar' : 'Agora não'}</button><button class="btn danger" type="button" data-remove>Remover conta</button></div>
      <span class="err" role="alert"></span></form>`;
  $('[data-cancel]', box).addEventListener('click', () => { acctForm[g] = null; openAcct(g, sel[g]); });
  $('form', box).addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target)), creds = credsOf(v), btn = $('.btn.primary', box);
    const patch = { name: v.name }; if (v.attendant !== undefined) patch.attendant = v.attendant;
    setAccts(await jarvis.updateAccount(a.id, patch));
    applyAttendant(a.id);
    if (creds) {
      btn.disabled = true; btn.textContent = 'Conferindo a chave…';
      const r = await jarvis.walletConnect(a.id, creds);
      btn.disabled = false; btn.textContent = 'Salvar';
      if (!r.ok) { $('.err', box).textContent = r.error; return; }
      setAccts(r.data); acctForm[g] = null; loadWallet(true); openAcct(g, ''); return;
    }
    acctForm[g] = null; openAcct(g, a.id);
  });
  $('[data-remove]', box).addEventListener('click', async (e) => {
    const b = e.target;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Clique de novo: sai da conta neste PC'; return; }
    wv[a.id]?.remove(); for (const o of [wv, wvReady, wvLogged, unread]) delete o[a.id];
    setAccts(await jarvis.removeAccount(a.id));
    acctForm[g] = null; openAcct(g, ''); renderCompact(); if (g === 'money') loadWallet(true);
  });
}
function setAccts(c) { cfg = c; accts = c.accounts || []; renderSegs(); renderInbox(); }

/** Abre a conversa: aceita a conta (id) ou o serviço ("whatsapp", "telegram"…). */
function openChat(idOrSvc, chatName) {
  const a = acct(idOrSvc) || accts.find((x) => x.svc === idOrSvc);
  const g = CATALOG[a?.svc || idOrSvc]?.group || 'chat';
  pinned = true; acctForm[g] = a ? null : { add: true, svc: CATALOG[idOrSvc] ? idOrSvc : undefined };
  if (g === 'mail') mailView = 'mail';
  if (a) sel[g] = a.id;
  expand(TAB_OF_GROUP[g]); openAcct(g, sel[g]);
  if (a && chatName && LOGGED_PROBE[a.svc]) setTimeout(() => openConversation(a.id, chatName), 400);
}
jarvis.onChatOpen(({ service }) => openChat(service));

// ---- nome do atendente no WhatsApp
// Na hora de enviar (Enter ou botão), põe "*Nome:*" na primeira linha e deixa o próprio WhatsApp enviar.
const ATT_JS = String.raw`((name) => {
  window.__jAtt = name;
  if (window.__jAttOn) return true;
  window.__jAttOn = true;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const SEND = ['button[aria-label="Enviar"]', 'button[aria-label="Send"]', '[data-icon="send"]', '[data-icon="wds-ic-send-filled"]'];
  const box = () => document.querySelector('#main footer [contenteditable="true"]');
  const tag = () => '*' + window.__jAtt + ':*';
  const text = (b) => (b.innerText || '').replace(/​/g, '');
  const needs = (b) => !!(window.__jAtt && b && text(b).trim() && !text(b).trimStart().startsWith(tag()));
  let pass = false, busy = false;
  const caret = (b, start) => { const r = document.createRange(); r.selectNodeContents(b); r.collapse(start); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  const signed = async (b) => { for (let i = 0; i < 8; i++) { await sleep(40); if (text(b).trimStart().startsWith(tag())) { await sleep(60); return text(b).trimStart().startsWith(tag()); } } return false; };
  // o cursor vai para dentro do primeiro texto: o editor ignora seleção fora dele
  const first = (b) => { const t = document.createTreeWalker(b, 4).nextNode(); if (t) getSelection().collapse(t, 0); else caret(b, true); };
  async function sign(b) {
    b.focus(); first(b); await sleep(40);
    // colar é o caminho que o editor do WhatsApp aceita com quebra de linha
    const d = new DataTransfer(); d.setData('text/plain', tag() + '\n');
    b.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    if (!(await signed(b)) && !text(b).includes(tag())) { first(b); await sleep(40); document.execCommand('insertText', false, tag() + ' '); await signed(b); }
    caret(b, false); await sleep(40);
  }
  const enter = (b) => b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  const sendBtn = () => { const e = document.querySelector(SEND.map((s) => '#main footer ' + s).join(',')); return e && (e.closest('button') || e); };
  async function go(b, how) {
    if (busy) return;
    busy = true;
    try {
      await sign(b);
      pass = true;
      if (how === 'key') {
        const before = text(b);
        enter(b); await sleep(300);
        if (text(b) === before) sendBtn()?.click();
      } else { const s = sendBtn(); if (s) s.click(); else enter(b); }
    } finally { pass = false; busy = false; }
  }
  window.addEventListener('keydown', (e) => {
    if (pass || e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const b = box();
    if (!b || !b.contains(e.target)) return;
    if (busy) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!needs(b)) return;
    // escolhendo alguém para marcar, um emoji ou resposta rápida: esse Enter é da lista
    const s = getSelection(), before = s.anchorNode && s.anchorNode.nodeType === 3 ? s.anchorNode.textContent.slice(0, s.anchorOffset) : '';
    if (/(^|\s)(@\S*|:[\wÀ-ÿ]{2,}|\/\w*)$/.test(before)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    go(b, 'key');
  }, true);
  window.addEventListener('click', (e) => {
    if (pass || !e.target.closest) return;
    const b = box();
    const hit = e.target.closest('#main footer button, #main footer [role="button"], #main footer span[data-icon]');
    if (!hit || !(hit.matches(SEND.join(',')) || hit.querySelector(SEND.join(','))) || !needs(b)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    go(b, 'click');
  }, true);
  return true;
})`;
function applyAttendant(id) {
  const a = acct(id);
  if (a?.svc === 'whatsapp' && wvReady[id]) wv[id].executeJavaScript(`${ATT_JS}(${JSON.stringify(a.attendant || '')})`).catch(() => {});
}

// ---------------------------------------------------------------- IAs
const aiWv = {};
let aiSel = localStorage.getItem('aiSel') || 'claude';
function selectAi(k) {
  if (k !== 'jarvis' && !AI_SITES[k]) k = 'claude';
  aiSel = k; localStorage.setItem('aiSel', k);
  const site = AI_SITES[k];
  if (site && !aiWv[k]) aiWv[k] = makeGuest(WEB_PART, site.url);
  renderAiSeg();
  $('#aiSlot').hidden = !site; $('#jarvisBot').hidden = !!site;
  $('#aiReload').hidden = $('#aiNew').hidden = !site;
  if (currentTab === 'bot') setTimeout(() => (site ? aiWv[k] : $('#botInput')).focus(), 60);
  placeChat();
}
function renderAiSeg() {
  fillRow($('#aiSeg'), Object.entries(AI_SITES).map(([k, s]) => `<button type="button" data-ai="${k}" class="${k === aiSel ? 'on' : ''}">${svcImg(k, s.name)}<span class="nm">${s.name}</span></button>`).join('')
    + `<button type="button" data-ai="jarvis" class="${aiSel === 'jarvis' ? 'on' : ''}">${icon('bot')}<span class="nm">Bot do Jarvis</span></button>`);
}
$('#aiSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-ai]'); if (b) selectAi(b.dataset.ai); });
$('#aiReload').innerHTML = icon('refresh');
$('#aiReload').addEventListener('click', () => aiWv[aiSel]?.reload());
$('#aiNew').innerHTML = `${icon('plus')}Nova conversa`;
$('#aiNew').addEventListener('click', () => aiWv[aiSel]?.loadURL(AI_SITES[aiSel].url).catch(() => {}));

// ---------------------------------------------------------------- navegador
const DOC_PART = 'jarvis-docs', isDocUrl = (u) => /^jarvisdoc:/i.test(u || ''); // documentos: sessão separada da internet
const isPath = (q) => /^([a-z]:[\\/]|\\\\[^\\]|file:\/\/)/i.test(q) || (!IS_WIN && /^[~/]/.test(q));
let webTabs = [], webSel = 0, webSide = false, webInfo = { name: '', bookmarks: [] };
let webMode = WEB_MODES[localStorage.getItem('webMode')] && !WEB_MODES[localStorage.getItem('webMode')].private ? localStorage.getItem('webMode') : 'chrome', torSt = { state: 'off', pct: 0, installed: false };
const blankTab = (mode = webMode) => ({ url: '', title: '', icon: '', el: null, mode });
const torWait = (t) => t?.mode === 'tor' && !isDocUrl(t.url) && torSt.state !== 'ready';
const activeWeb = () => webTabs[webSel];
function saveWeb() { // abas privadas (DuckDuckGo e Tor) não ficam guardadas
  const keep = webTabs.filter((t) => !WEB_MODES[t.mode]?.private);
  localStorage.setItem('webTabs', JSON.stringify({ sel: Math.max(0, keep.indexOf(activeWeb())), tabs: keep.map((t) => ({ url: t.url, title: t.title, icon: t.icon, path: t.path, mode: t.mode, pin: t.pin })) })); }
function restoreWeb() {
  try {
    const s = JSON.parse(localStorage.getItem('webTabs') || '{}');
    webTabs = (s.tabs || []).slice(0, 30).map((t) => ({ ...t, mode: WEB_MODES[t.mode] ? t.mode : 'chrome', el: null })); webSel = Math.min(s.sel || 0, Math.max(0, webTabs.length - 1));
  } catch { /* começa vazio */ }
  if (!webTabs.length) webTabs = [blankTab()];
}
function wake(t) { // a aba só carrega quando é aberta de verdade
  if (t.el || !t.url) return;
  if (torWait(t)) { if (torSt.state === 'off') jarvis.tor('start'); return; } // espera a rede Tor
  const doc = t.doc = isDocUrl(t.url), el = t.el = makeGuest(doc ? DOC_PART : WEB_MODES[t.mode].part, t.url, { doc });
  const upd = () => { try { t.url = el.getURL() || t.url; } catch { /* carregando */ } saveWeb(); if (activeWeb() === t) renderWebBar(); };
  el.addEventListener('did-navigate', () => { t.icon = ''; upd(); renderWebTabs(); if (doc) jarvis.docsPath(t.url).then((p) => { t.path = p; saveWeb(); if (activeWeb() === t) renderWebBar(); }); });
  el.addEventListener('did-navigate-in-page', upd);
  el.addEventListener('page-title-updated', (e) => { t.title = e.title; renderWebTabs(); saveWeb(); });
  el.addEventListener('page-favicon-updated', (e) => { if (WEB_MODES[t.mode].private) return; t.icon = e.favicons?.[0] || ''; renderWebTabs(); saveWeb(); } /* na aba privada, buscar o ícone daqui sairia fora do Tor */);
  el.addEventListener('did-start-loading', () => { t.loading = true; renderWebTabs(); });
  el.addEventListener('did-stop-loading', () => { t.loading = false; renderWebTabs(); if (activeWeb() === t) renderWebBar(); });
}
/** O que foi digitado: endereço vira site; o resto vira pesquisa. */
function toUrl(q) {
  q = q.trim();
  if (/^https?:\/\/\S+$/i.test(q)) return q;
  if (/^localhost(:\d+)?(\/\S*)?$/i.test(q) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/\S*)?$/.test(q)) return 'http://' + q;
  if (/^[^\s/]+\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(q)) return 'https://' + q;
  return WEB_MODES[activeWeb()?.mode || webMode].search + encodeURIComponent(q);
}
function webGo(url) {
  const t = activeWeb();
  t.url = url; t.title = ''; t.icon = ''; t.path = '';
  if (t.el && t.doc !== isDocUrl(url)) { t.el.remove(); t.el = null; } // documento e site usam sessões diferentes
  if (!t.el) wake(t); else try { t.el.loadURL(url).catch(() => {}); } catch { t.el.src = url; /* a aba ainda estava abrindo */ }
  renderWeb(); saveWeb();
}
function webOpen(url, background, mode) {
  mode = isDocUrl(url) ? 'chrome' : WEB_MODES[mode] ? mode : webMode;
  if (!/^https?:/i.test(url || '') && !isDocUrl(url)) return;
  if (!activeWeb().url && !background && activeWeb().mode === mode) webGo(url);
  else {
    const t = { ...blankTab(mode), url };
    const at = Math.max(webSel + 1, pinCount()); // as fixas ficam sempre juntas no começo
    webTabs.splice(at, 0, t);
    if (background) wake(t); else webSel = at;
  }
  saveWeb();
  if (!background) { pinned = true; expand('web'); }
  renderWeb();
}
/** Documentos, pastas e projetos: cada um numa aba. */
async function openDocs(paths) {
  const r = Array.isArray(paths) ? await jarvis.docsOpen(paths) : await jarvis.docsPick(paths === 'folder');
  if (!r.ok) return showActivity({ glyph: 'warn', title: 'Não abriu', body: /ENOENT|no such/i.test(r.error) ? 'Não achei esse arquivo ou pasta.' : r.error });
  r.data.forEach((d) => webOpen(d.url));
}
jarvis.onDocOpened((d) => webOpen(d.url));
jarvis.onWebOpen(({ url, background, mode }) => webOpen(url, background, mode));
/** noModes: só sites e contas (o navegador instalado tem prioridade quando a pessoa tem o atalho dele). */
function openSite(name, noModes) {
  const n = norm(name || '').replace(/^(o|a)\s+/, ''), find = (list) => Object.entries(list).find(([k, s]) => k === n || norm(s.name) === n);
  const mail = { outlook: ['m365', 'outlook'], 'outlook web': ['m365', 'outlook'], gmail: ['google'] }[n];
  if (mail) { openChat(accts.find((a) => mail.includes(a.svc))?.id || mail[0]); return true; }
  const md0 = !noModes && Object.keys(WEB_MODES).find((k) => k === n || norm(WEB_MODES[k].name) === n); if (md0) { pinned = true; expand('web'); webNew(md0); return true; }
  const hit = find(SITES); if (hit) { webOpen(hit[1].url); return true; }
  const ai = find(AI_SITES); if (ai) { pinned = true; expand('bot'); selectAi(ai[0]); return true; }
  const a = accts.find((x) => norm(x.name) === n || norm(CATALOG[x.svc].name) === n); if (a) { openChat(a.id); return true; }
  return false;
}
function webNew(mode) { webTabs.push(blankTab(WEB_MODES[mode] ? mode : WEB_MODES[activeWeb()?.mode]?.private ? activeWeb().mode : webMode)); webSel = webTabs.length - 1; renderWeb(); saveWeb(); $('#webAddr').focus(); }
function webClose(i, force) {
  if (webTabs[i]?.pin && !force) return;
  const gone = webTabs[i]?.mode; webTabs[i]?.el?.remove(); webTabs.splice(i, 1);
  if (WEB_MODES[gone]?.private && !webTabs.some((t) => t.mode === gone && t.url)) jarvis.webClear(gone);
  if (!webTabs.length) webTabs = [blankTab()];
  if (i < webSel || webSel >= webTabs.length) webSel = Math.max(0, webSel - 1);
  renderWeb(); saveWeb();
}
const pinCount = () => webTabs.filter((t) => t.pin).length;
const canPin = (t) => !!t?.url && (isDocUrl(t.url) || !WEB_MODES[t.mode]?.private); // as privadas somem ao fechar o Jarvis
/** Fixa ou solta a aba: fixa fica no começo, só com o ícone, e não fecha sem querer. */
function webPin(i) {
  const t = webTabs[i], cur = activeWeb(); if (!t || (!t.pin && !canPin(t))) return;
  webTabs.splice(i, 1); t.pin = !t.pin;
  webTabs.splice(pinCount(), 0, t); // conta sem ela: vai para o fim das fixas ou logo depois delas
  webSel = webTabs.indexOf(cur); renderWeb(); saveWeb();
}
function webDup(i) { const t = webTabs[i]; if (!t?.url) return; const at = Math.max(i + 1, pinCount()); webTabs.splice(at, 0, { ...blankTab(t.mode), url: t.url, title: t.title, icon: t.icon, path: t.path }); webSel = at; renderWeb(); saveWeb(); }
function webCloseOthers(i) { const keep = webTabs[i]; for (const t of [...webTabs]) if (t !== keep && !t.pin) webClose(webTabs.indexOf(t)); webSel = webTabs.indexOf(keep); renderWeb(); saveWeb(); }
function renderWeb() {
  const t = activeWeb();
  if (currentTab === 'web') wake(t);
  $('#webStart').hidden = !!t.url || torWait(t);
  renderTor(); if (!t.url) loadWebInfo(t.mode);
  renderWebTabs(); renderWebBar(); placeChat();
  if (currentTab === 'web' && t.el) setTimeout(() => { if (activeWeb() === t && document.activeElement?.tagName !== 'INPUT') t.el?.focus(); }, 60);
}
function renderWebTabs() {
  if (segDrag) return; // arrastando uma aba
  fillRow($('#webTabs'), webTabs.map((t, i) => `<div class="wtab ${i === webSel ? 'on' : ''} ${t.pin ? 'pin' : ''}" data-wt="${i}" data-mode="${t.mode}" title="${esc(t.title || t.url || 'Nova aba')}">${t.loading ? '<span class="spin"></span>' : t.icon ? `<img src="${esc(t.icon)}" alt="">` : WEB_MODES[t.mode]?.private && !isDocUrl(t.url) ? modeIcon(t.mode) : t.pin && !isDocUrl(t.url) ? `<span class="svc-l">${letter(t.title || t.url.replace(/^https?:\/\/(www\.)?/, ''))}</span>` : icon(isDocUrl(t.url) ? 'file' : 'web')}<span>${esc(t.title || (isDocUrl(t.url) ? (t.path || 'Documento').split(/[\\/]/).pop() : t.url ? t.url.replace(/^https?:\/\/(www\.)?/, '') : 'Nova aba'))}</span>${t.pin ? '' : `<button type="button" data-wx="${i}" title="Fechar aba (Ctrl+W)">${icon('close')}</button>`}</div>`).join('')
    + `<button type="button" class="hbtn" data-wnew title="Nova aba (Ctrl+T)">${icon('plus')}</button>`);
}
function renderWebBar() {
  const t = activeWeb(); let back = false, fwd = false;
  $('#webPin').disabled = !t.pin && !canPin(t); $('#webPin').classList.toggle('on', !!t.pin); $('#webPin').setAttribute('aria-pressed', !!t.pin);
  $('#webPin').title = t.pin ? 'Soltar esta aba' : t.url && !canPin(t) ? 'Abas privadas não podem ser fixadas' : 'Fixar esta aba';
  try { back = !!t.el?.canGoBack(); fwd = !!t.el?.canGoForward(); } catch { /* ainda sem página */ }
  $('#webBack').disabled = !back; $('#webFwd').disabled = !fwd; $('#webReload').disabled = $('#webExt').disabled = !t.url;
  fillRow($('#modeBtn'), modeIcon(t.mode) + icon('down')); $('#modeBtn').hidden = isDocUrl(t.url);
  $('#webAddr').placeholder = `Digite um endereço ou pesquise no ${WEB_MODES[t.mode].engine}`;
  if (document.activeElement !== $('#webAddr')) $('#webAddr').value = isDocUrl(t.url) ? t.path || '' : t.url;
  renderZoom();
  $('#webExt').title = isDocUrl(t.url) ? 'Abrir no programa padrão' : `Abrir esta página no ${webInfo.name || 'navegador padrão'}`;
}
$('#webTabs').addEventListener('click', (e) => {
  const x = e.target.closest('[data-wx]'), t = e.target.closest('[data-wt]');
  if (x) return webClose(+x.dataset.wx);
  if (e.target.closest('[data-wnew]')) { webNew(); $('#webTabs').scrollLeft = 1e6; return; }
  if (t) { webSel = +t.dataset.wt; renderWeb(); saveWeb(); }
});
$('#webTabs').addEventListener('auxclick', (e) => { const t = e.target.closest('[data-wt]'); if (t && e.button === 1) webClose(+t.dataset.wt); });
sortable($('#webTabs'), '[data-wt]', () => {
  const cur = activeWeb(), l = $$('#webTabs [data-wt]').map((x) => webTabs[+x.dataset.wt]);
  webTabs = [...l.filter((t) => t.pin), ...l.filter((t) => !t.pin)]; webSel = webTabs.indexOf(cur); renderWeb(); saveWeb();
});
$('#webTabs').addEventListener('wheel', (e) => { $('#webTabs').scrollLeft += e.deltaY; }, { passive: true });
$('#webTabs').addEventListener('error', (e) => { // ícone que o site anuncia mas não entrega
  const t = webTabs[e.target.closest?.('[data-wt]')?.dataset.wt]; if (t && e.target.tagName === 'IMG' && e.target.getAttribute('src') === t.icon) { t.icon = ''; renderWebTabs(); }
}, true);
$('#webTabs').addEventListener('contextmenu', (e) => {
  const b = e.target.closest('[data-wt]'); if (!b) return; e.preventDefault();
  const i = +b.dataset.wt, t = webTabs[i], m = $('#tabMenu'), main = $('#main').getBoundingClientRect();
  const it = (act, ic, txt, off) => `<button type="button" data-tm="${act}" ${off ? 'disabled' : ''}>${icon(ic)}${txt}</button>`;
  m.innerHTML = it('pin', 'pin', t.pin ? 'Soltar aba' : 'Fixar aba', !t.pin && !canPin(t)) + it('dup', 'plus', 'Duplicar aba', !t.url) + it('close', 'close', 'Fechar aba') + it('others', 'close', 'Fechar as outras', !webTabs.some((x) => x !== t && !x.pin));
  m.__t = t; m.hidden = false; m.style.left = Math.min(e.clientX - main.left, main.width - 210) + 'px';
  $('button:not(:disabled)', m)?.focus();
});
const closeTabMenu = () => { $('#tabMenu').hidden = true; };
$('#tabMenu').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tm]'); if (!b) return; const i = webTabs.indexOf($('#tabMenu').__t); closeTabMenu(); if (i < 0) return;
  ({ pin: () => webPin(i), dup: () => webDup(i), close: () => webClose(i, true), others: () => webCloseOthers(i) })[b.dataset.tm]();
});
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#tabMenu')) closeTabMenu(); });
window.addEventListener('blur', closeTabMenu);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#tabMenu').hidden) { e.stopImmediatePropagation(); closeTabMenu(); } }, true);
$('#webPin').innerHTML = icon('pin'); $('#webPin').addEventListener('click', () => webPin(webSel));
$('#webBack').innerHTML = icon('back'); $('#webFwd').innerHTML = icon('forward'); $('#webReload').innerHTML = icon('refresh');
$('#webExt').innerHTML = icon('external'); $('#webSideBtn').innerHTML = icon('panel');
const webActs = {
  back: () => { if (activeWeb().el?.canGoBack()) activeWeb().el.goBack(); }, forward: () => { if (activeWeb().el?.canGoForward()) activeWeb().el.goForward(); },
  reload: () => { const t = activeWeb(); if (torWait(t)) return jarvis.tor('start'); t.el?.reload(); }, new: () => webNew(), close: () => webClose(webSel), address: () => { $('#webAddr').focus(); $('#webAddr').select(); },
  next: () => { webSel = (webSel + 1) % webTabs.length; renderWeb(); }, prev: () => { webSel = (webSel - 1 + webTabs.length) % webTabs.length; renderWeb(); },
};
$('#webBack').addEventListener('click', webActs.back); $('#webFwd').addEventListener('click', webActs.forward); $('#webReload').addEventListener('click', webActs.reload);
$('#webExt').addEventListener('click', async () => { const u = activeWeb().url; if (!isDocUrl(u)) return jarvis.openExternal(u); const r = await jarvis.docsExternal(u); if (!r.ok) showActivity({ glyph: 'warn', title: 'Não abriu', body: r.error }); });
$('#webSideBtn').addEventListener('click', () => setWebSide(!webSide));
$('#webAddrForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#webAddr').value; if (!v.trim()) return; $('#webAddr').blur(); if (isPath(v.trim())) return openDocs([v.trim()]); webGo(toUrl(v)); });
$('#webAddr').addEventListener('focus', () => setTimeout(() => $('#webAddr').select(), 0));
jarvis.onWebKey((k) => { if (state === 'expanded' && currentTab === 'web') webActs[k]?.(); });
document.addEventListener('keydown', (e) => {
  if (state !== 'expanded' || currentTab !== 'web' || !e.ctrlKey || e.altKey) return;
  const k = { t: 'new', w: 'close', l: 'address' }[e.key.toLowerCase()];
  if (k) { e.preventDefault(); webActs[k](); }
});
function setWebSide(on) { webSide = on; $('#webSide').hidden = !on; $('#webSideBtn').classList.toggle('on', on); placeChat(); }
function renderStart() {
  $('#startTiles').innerHTML = Object.entries(SITES).map(([k, s]) => `<button type="button" class="tile" data-site="${esc(s.url)}">${svc[k] ? `<img src="${esc(svc[k])}" alt="">` : `<div class="fallback">${letter(s.name)}</div>`}<span>${esc(s.name)}</span></button>`).join('');
  $('#startBook').innerHTML = webInfo.bookmarks.length ? `<h3>Favoritos do ${esc(webInfo.from || webInfo.name)}</h3><div class="books">${webInfo.bookmarks.slice(0, 60).map((b) => `<button type="button" data-site="${esc(b.url)}" title="${esc(b.url)}"><span class="svc-l">${letter(b.name)}</span><span class="nm">${esc(b.name)}</span></button>`).join('')}</div>` : '';
}
$('#webStart').addEventListener('click', (e) => { const d = e.target.closest('[data-pick-doc]'); if (d) { pinned = true; return openDocs(d.dataset.pickDoc ? 'folder' : 'files'); } const b = e.target.closest('[data-site]'); if (b) webGo(b.dataset.site); });
let infoMode = '';
async function loadWebInfo(mode = activeWeb()?.mode || webMode) { if (infoMode === mode) return; infoMode = mode; const i = await jarvis.webInfo(mode); if (infoMode === mode) { webInfo = i; renderStart(); renderWebBar(); } }

// ---- escolher o navegador da aba
const modeIcon = (k) => { const s = webInfo.icons?.[k] || svc['b_' + k]; return s ? `<img class="svc" src="${esc(s)}" alt="">` : `<span class="svc-l">${letter(WEB_MODES[k].name)}</span>`; };
function toggleModes(on = $('#modeBox').hidden) {
  $('#modeBox').hidden = !on; $('#modeBtn').setAttribute('aria-expanded', on); if (!on) return;
  const t = activeWeb(), inst = webInfo.installed || [];
  $('#modeBox').innerHTML = `<div class="mode-h">Navegar nesta aba como</div>${Object.entries(WEB_MODES).map(([k, m]) => `<button type="button" data-mode-set="${k}" class="${k === t.mode ? 'on' : ''}">${modeIcon(k)}<span><b>${m.name}</b><small>${m.desc}</small></span>${k === t.mode ? icon('check') : ''}</button>`).join('')}`
    + (inst.length && /^https?:/i.test(t.url) ? `<div class="mode-h sep">Abrir no programa instalado</div><div class="mode-out">${inst.map((k) => `<button type="button" data-mode-out="${k}" title="${WEB_MODES[k].name}">${modeIcon(k)}</button>`).join('')}</div>` : '');
}
/** Troca o navegador da aba; a página atual recarrega nele. As próximas abas seguem a escolha, menos nos privados. */
function setMode(k) {
  const t = activeWeb(), old = t.mode; toggleModes(false); if (!WEB_MODES[k] || k === old) return;
  if (t.pin && WEB_MODES[k].private) webPin(webSel);
  t.el?.remove(); t.el = null; t.mode = k; t.icon = '';
  if (!WEB_MODES[k].private) { webMode = k; localStorage.setItem('webMode', k); }
  if (WEB_MODES[old].private && !webTabs.some((x) => x.mode === old && x.url)) jarvis.webClear(old);
  renderWeb(); saveWeb(); if (!t.url && k !== 'tor') $('#webAddr').focus();
}
$('#modeBtn').addEventListener('click', () => toggleModes());
$('#modeBox').addEventListener('click', async (e) => {
  const s = e.target.closest('[data-mode-set]'), o = e.target.closest('[data-mode-out]');
  if (s) setMode(s.dataset.modeSet);
  if (o) { toggleModes(false); const r = await jarvis.webOpenIn(o.dataset.modeOut, activeWeb().url); if (!r.ok) showActivity({ glyph: 'warn', title: 'Não abriu', body: r.error }); }
});
document.addEventListener('pointerdown', (e) => { if (!$('#modeBox').hidden && !e.target.closest('#modeBox, #modeBtn')) toggleModes(false); });

// ---- extensões (bloqueador de anúncios)
let ext = { on: false, off: [] }, extBusy = false;
const extHost = () => { try { const u = new URL(activeWeb().url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
const extWc = () => { try { return activeWeb().el?.getWebContentsId() || 0; } catch { return 0; } };
async function loadExt() { ext = await jarvis.extGet(extWc()); renderExt(); }
function toggleExt(on = $('#extBox').hidden) {
  $('#extBox').hidden = !on; $('#extBtn').setAttribute('aria-expanded', on); if (on) { renderExt(); loadExt(); }
}
function renderExt() {
  $('#extBtn').classList.toggle('on', ext.on); renderAdBtn();
  if ($('#extBox').hidden) return;
  const host = extHost(), here = !ext.off.includes(host);
  const sw = (k, on, off) => `<label class="switch"><input type="checkbox" data-ext="${k}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}><span></span></label>`;
  $('#extBox').innerHTML = `<div class="mode-h">Extensões</div>
    <div class="ext">${icon('eyeOff')}<div><b>Bloqueador de anúncios</b><small>${extBusy ? 'Baixando as listas…' : 'Tira anúncios e rastreadores dos sites e da música'}</small></div>${extBusy ? '<span class="spin"></span>' : sw('on', ext.on)}</div>
    ${ext.on && host ? `<div class="ext">${icon('web')}<div><b>Bloquear em ${esc(host)}</b><small>${here ? `${ext.count || 0} ${ext.count === 1 ? 'bloqueio' : 'bloqueios'} nesta página` : 'Desligado aqui. Use se o site não abrir direito.'}</small></div>${sw('site', here)}</div>` : ''}
    ${ext.error ? `<p class="err">${esc(ext.error)}</p>` : ''}
    <p class="ext-n">${ext.on && ext.at ? `Listas do EasyList e do uBlock Origin, de ${new Date(ext.at).toLocaleDateString('pt-BR')}. ` : ''}Não vale para chats e e-mails.</p>`;
}
async function setExt(patch) {
  extBusy = !!patch.on; renderExt(); ext = await jarvis.extSet(patch); extBusy = false; renderExt();
  // a regra entra quando a página abre de novo; a música só recomeça se estiver parada num anúncio
  activeWeb()?.el?.reload(); if (patch.on && ext.on && inner?.ad) playerEl?.reload();
}
$('#extBtn').innerHTML = icon('puzzle');
$('#extBtn').addEventListener('click', () => toggleExt());
$('#extBox').addEventListener('change', (e) => { const k = e.target.dataset.ext; if (k === 'on') setExt({ on: e.target.checked }); else if (k === 'site') setExt({ site: extHost(), block: e.target.checked }); });
document.addEventListener('pointerdown', (e) => { if (!$('#extBox').hidden && !e.target.closest('#extBox, #extBtn')) toggleExt(false); });
jarvis.onExt(loadExt);
jarvis.onGoogleNo((to) => showActivity({
  source: 'google', app: 'Google', title: 'O Google não aceitou o login dentro do Jarvis',
  body: to ? 'Ele recusa navegadores embutidos. Dá para usar no seu navegador.' : 'Ele recusa navegadores embutidos. Entre neste site com e-mail e senha, se ele tiver essa opção.',
  actions: to ? [{ label: 'Abrir no navegador', cls: 'accept', icon: 'external', fn: () => { endActivity(); jarvis.openExternal(to); } }] : null,
}, 20000));

// ---- rede Tor
function renderTor() {
  const t = activeWeb(), on = torWait(t), s = torSt; $('#torView').hidden = !on; if (!on) return;
  if (s.state === 'off' && s.installed) jarvis.tor('start');
  fillRow($('#torView'), `<div class="tor">${modeIcon('tor')}<h2>${{ off: 'Navegar pela rede Tor', download: 'Baixando o Tor', connecting: 'Conectando à rede Tor', error: 'O Tor não conectou' }[s.state]}</h2>
    <p>${s.state === 'error' ? esc(s.error) : 'Os sites veem o IP da rede Tor em vez do seu, e os endereços .onion abrem. É mais lento, e alguns sites bloqueiam.'}</p>
    ${s.state === 'download' || s.state === 'connecting' ? `<div class="tor-bar"><div style="width:${Math.max(4, s.pct)}%"></div></div><small>${s.pct}%</small>` : `<button type="button" class="btn primary" data-tor-go>${s.state === 'error' ? 'Tentar de novo' : s.installed ? 'Conectar' : 'Baixar o Tor e conectar'}</button>`}
    ${s.installed ? '' : '<small>Baixa o programa oficial do Tor Project (uns 24 MB), uma vez só.</small>'}
    <small>Para anonimato forte, use o Tor Browser oficial: ele também disfarça o seu computador.</small></div>`);
}
$('#torView').addEventListener('click', (e) => { if (e.target.closest('[data-tor-go]')) jarvis.tor('start', true); });
jarvis.onTor((s) => {
  torSt = s;
  if (s.state !== 'ready') webTabs.forEach((t) => { if (t.mode === 'tor' && t.el && !t.doc) { t.el.remove(); t.el = null; } });
  if (activeWeb()?.mode === 'tor') { if (s.state === 'ready') renderWeb(); else { renderTor(); placeChat(); } }
});
jarvis.tor('state').then((r) => { if (r.ok) torSt = r.data; });

// ---------------------------------------------------------------- player de música por dentro
let playerEl = null, playerOpen = false, playerAt = 0;
const PLAYER_JS = `(() => {
  const ok = document.querySelector('ytmusic-you-there-renderer button'); // "continua ouvindo?"
  if (ok && ok.offsetParent) ok.click();
  const v = document.querySelector('video');
  if (document.querySelector('.ad-showing')) {
    const b = [...document.querySelectorAll('.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button')].find((x) => { const r = x.getBoundingClientRect(), s = getComputedStyle(x); return r.width > 0 && s.display !== 'none' && s.visibility !== 'hidden' && !x.disabled; }), r = b && b.getBoundingClientRect();
    return { ad: true, skip: r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null, pos: v ? v.currentTime : 0, status: v && !v.paused && !v.ended ? 'Playing' : 'Paused' };
  }
  const m = navigator.mediaSession && navigator.mediaSession.metadata;
  if (!v || !m || !m.title) return null;
  const a = m.artwork && m.artwork.length ? m.artwork[m.artwork.length - 1].src : '';
  return { title: m.title, artist: m.artist || '', album: m.album || '', art: a, pos: v.currentTime || 0, dur: isFinite(v.duration) ? v.duration : 0, status: v.paused ? 'Paused' : 'Playing' };
})()`;
const PLAYER_ACT = {
  play: `document.querySelector('video')?.play()`, pause: `document.querySelector('video')?.pause()`,
  next: `document.querySelector('ytmusic-player-bar .next-button')?.click()`, prev: `document.querySelector('ytmusic-player-bar .previous-button')?.click()`,
};
function playInner(id, m) {
  if (extMedia.status === 'Playing' && extMedia.title !== inner?.title) jarvis.media('pause'); // não toca duas coisas juntas
  const url = 'https://music.youtube.com/watch?v=' + encodeURIComponent(id);
  if (!playerEl) playerEl = makeGuest(WEB_PART, url, { autoplay: true }); else playerEl.loadURL(url).catch(() => {});
  playerAt = Date.now();
  setInner({ title: m.title, artist: m.artist, album: m.album || '', art: m.thumb, pos: 0, dur: 0, status: 'Playing' }); renderAdBtn();
}
const innerSig = () => inner && `${inner.title}|${inner.status}|${inner.art}`;
function setInner(m) {
  const before = innerSig();
  inner = m && { ...m, inner: true, app: 'inner', appName: 'YouTube Music', appIcon: svc.ytmusic || null };
  if (before !== innerSig()) jarvis.innerMedia(inner && { title: inner.title, artist: inner.artist, status: inner.status, art: inner.art, appName: inner.appName, appIcon: inner.appIcon });
  pickMedia();
}
let stuckAt = 0, stuckPos = -1;
/** Leitura do player. Se diz que toca mas o tempo não anda há 6 s, está parado. */
function readInner(m) {
  if (m.status !== 'Playing' || m.pos !== stuckPos) { stuckPos = m.pos; stuckAt = Date.now(); }
  const status = m.status === 'Playing' && m.pos > 0 && Date.now() - stuckAt > 6000 ? 'Paused' : m.status;
  if (m.ad) { if (inner) setInner({ ...inner, artist: m.skip ? 'Anúncio do YouTube: já dá para pular' : 'Anúncio do YouTube antes da música', pos: 0, dur: 0, status, ad: true, skip: m.skip }); } else setInner({ ...m, status });
  renderAdBtn();
}
/** Pula pelo botão do próprio YouTube, que só aceita clique de verdade. */
async function skipAd() {
  const s = inner?.skip; if (!s || !playerEl) return;
  const z = playerEl.getZoomFactor(), p = { x: Math.round(s.x * z), y: Math.round(s.y * z) };
  // página escondida não recebe clique: fica transparente só durante ele
  const hidden = !playerEl.classList.contains('on'), see = (v) => { playerEl.style.visibility = guestHost.style.visibility = v; };
  if (hidden) { playerEl.style.opacity = '0'; see('visible'); await sleep(250); }
  try {
    await playerEl.sendInputEvent({ type: 'mouseMove', ...p }); for (const type of ['mouseDown', 'mouseUp']) await playerEl.sendInputEvent({ type, ...p, button: 'left', clickCount: 1 });
    await sleep(350);
  } finally { if (hidden && playerEl) { see(''); playerEl.style.opacity = ''; } }
  try { const m = await playerEl.executeJavaScript(PLAYER_JS); if (m) readInner(m); } catch { /* trocando de música */ }
}
function renderAdBtn() {
  const b = $('#adBtn'), act = !inner?.ad ? '' : inner.skip ? 'skip' : ext.on ? '' : 'block';
  b.hidden = !act; if (act && b.dataset.act !== act) { b.dataset.act = act; b.textContent = act === 'skip' ? 'Pular anúncio' : 'Bloquear anúncios'; }
}
$('#adBtn').addEventListener('click', async () => { const b = $('#adBtn'); if (b.dataset.act === 'skip') return skipAd(); b.disabled = true; b.textContent = 'Baixando as listas…'; await setExt({ on: true }); b.disabled = false; b.dataset.act = ''; renderAdBtn(); if (ext.error) showActivity({ glyph: 'warn', title: 'O bloqueador não ligou', body: ext.error }); });
async function pollInner() {
  if (playerEl) {
    let m = null; try { m = await playerEl.executeJavaScript(PLAYER_JS); } catch { /* trocando de música */ }
    if (m && playerEl) readInner(m);
    else if (playerEl && Date.now() - playerAt > 25000 && inner && !inner.dur && inner.status === 'Playing') setInner({ ...inner, status: 'Paused' });
  }
  setTimeout(pollInner, 1000);
}
async function innerCmd(c) {
  if (c === 'next' && inner?.skip) return skipAd();
  if (c === 'toggle') c = inner?.status === 'Playing' ? 'pause' : 'play';
  try { await playerEl.executeJavaScript(`${PLAYER_ACT[c]}; true`, true); await sleep(60); const m = await playerEl.executeJavaScript(PLAYER_JS); stuckPos = -1; if (m) readInner(m); } catch { /* página trocando */ }
}
function setPlayerOpen(on) {
  playerOpen = on && !!playerEl;
  $('#playerSlot').hidden = !playerOpen; $('#musicFind').hidden = playerOpen;
  $('#playerBtn').innerHTML = `${icon('screen')}${playerOpen ? 'Voltar para a busca' : 'Ver player'}`;
  placeChat();
}
$('#playerBtn').addEventListener('click', () => setPlayerOpen(!playerOpen));
$('#playerStop').addEventListener('click', () => { playerEl?.remove(); playerEl = null; setPlayerOpen(false); setInner(null); renderMusic(); renderAdBtn(); });

// ---------------------------------------------------------------- resumo na tela inicial
function renderInbox() {
  const list = accts.filter((a) => a.used && CATALOG[a.svc]?.group !== 'money');
  fillRow($('#homeInbox'), list.map((a) => `<button type="button" class="chip" data-open-acct="${esc(a.id)}" title="${esc(a.name)}${unread[a.id] ? `: ${unread[a.id]} não lidas` : ''}">${svcImg(a.svc, a.name)}<span class="nm">${esc(a.name)}</span>${unread[a.id] ? `<b>${unread[a.id] > 99 ? '99+' : unread[a.id]}</b>` : ''}</button>`).join('')
    + (groupOf('mail').length ? '' : `<button type="button" class="chip ghost" data-open-mail>${icon('mail')}<span class="nm">Adicionar e-mail</span></button>`));
}
$('#homeInbox').addEventListener('click', (e) => {
  const b = e.target.closest('[data-open-acct]');
  if (b) return openChat(b.dataset.openAcct);
  if (e.target.closest('[data-open-mail]')) { mailView = 'mail'; acctForm.mail = { add: true }; showTab('mail'); }
});

function initGuests() {
  accts = cfg.accounts || [];
  restoreWeb(); renderWebTabs(); renderStart(); renderSegs(); renderAiSeg(); renderInbox(); setPlayerOpen(false);
  // contas já usadas ficam vivas em segundo plano, para avisar das mensagens
  accts.filter((a) => a.used && CATALOG[a.svc]?.group !== 'money').forEach(loadAcct);
  pollInner();
}
