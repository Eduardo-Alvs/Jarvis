/* Controle de áudio, VPN e a área de soltar arquivos e links. */

// ---------------------------------------------------------------- controle de áudio
// Duas origens: programas do Windows (volume do mixer) e páginas abertas dentro do Jarvis (volume por site).
let mix = { master: null, apps: [], err: '' }, mixOpen = false, mixT = 0, mixSeq = 0, mixDrag = '';
const mixIcons = {}, mixSeen = new Set(), guestVol = new WeakMap();
const BROWSER = /^(msedge|chrome|brave|opera|vivaldi|firefox)$/;
const SELF = /^(jarvis|electron)$/;
function allGuests() {
  const out = [];
  for (const a of accts) if (wv[a.id]) out.push({ key: 'g:' + a.id, el: wv[a.id], name: a.name, svc: a.svc });
  for (const k in aiWv) out.push({ key: 'g:ai' + k, el: aiWv[k], name: AI_SITES[k].name, svc: k });
  for (const k in noteWv) out.push({ key: 'g:n' + k, el: noteWv[k], name: NOTE_SITES[k].name, svc: k });
  webTabs.forEach((t) => { if (t.el) out.push({ key: 'g:w' + (t.key ||= Math.random().toString(36).slice(2)), el: t.el, name: t.title || 'Navegador', img: t.icon }); });
  if (playerEl) out.push({ key: 'g:player', el: playerEl, name: inner?.title ? `YouTube Music · ${inner.title}` : 'YouTube Music', svc: 'ytmusic' });
  return out;
}
function guestRows() {
  return allGuests().map((g) => {
    let on = false, mute = false; try { on = g.el.isCurrentlyAudible(); mute = g.el.isAudioMuted(); } catch { return null; /* carregando */ }
    if (on) mixSeen.add(g.key);
    return on || mute || mixSeen.has(g.key) ? { ...g, on, mute, vol: guestVol.get(g.el) ?? 100, sub: on ? 'Dentro do Jarvis' : 'Dentro do Jarvis, em silêncio' } : null;
  }).filter(Boolean);
}
function appRows() {
  return mix.apps.filter((a) => !SELF.test(a.id)).map((a) => {
    if (a.active) mixSeen.add(a.id);
    const site = BROWSER.test(a.id) && extMedia.web && norm(extMedia.app || '').includes(a.id.replace('msedge', 'edge')) && extMedia.appName !== 'Navegador' ? extMedia : null;
    return { key: a.id, name: site ? site.appName : a.name, sub: site ? `${a.name}: vale para todas as abas dele` : a.active ? (BROWSER.test(a.id) ? 'Vale para todas as abas' : 'Tocando') : 'Em silêncio', img: site ? site.appIcon : mixIcons[a.id], vol: a.vol, mute: a.mute, on: a.active };
  }).filter((r) => r.on || r.mute || mixSeen.has(r.key));
}
const mixRow = (r) => `<div class="mix-row ${r.mute ? 'off' : ''}"><button type="button" class="mix-ic" data-mix-mute="${esc(r.key)}" title="${r.mute ? 'Ligar o som' : 'Silenciar'}" aria-label="${r.mute ? 'Ligar o som de' : 'Silenciar'} ${esc(r.name)}">${r.master ? icon(r.mute ? 'volumeOff' : 'volume') : r.mute ? icon('volumeOff') : r.img ? `<img src="${esc(r.img)}" alt="">` : svc[r.svc] ? `<img src="${esc(svc[r.svc])}" alt="">` : icon('volume')}</button>
  <div class="txt"><div class="t">${esc(r.name)}</div>${r.sub ? `<div class="s">${esc(r.sub)}</div>` : ''}<input type="range" min="0" max="100" value="${r.vol}" data-mix-vol="${esc(r.key)}" style="--v:${r.vol}%" aria-label="Volume de ${esc(r.name)}"></div><span class="n">${r.vol}</span></div>`;
function renderMix() {
  if (!mixOpen || mixDrag) return; // não redesenha embaixo do dedo
  const rows = [...guestRows(), ...appRows()];
  const focus = document.activeElement?.dataset?.mixVol;
  fillRow($('#mixBox'), `${mix.master ? mixRow({ key: 'master', name: 'Volume geral', master: true, ...mix.master }) : ''}
    <div class="mix-sep">Tocando agora</div>${rows.map(mixRow).join('') || '<div class="empty">Nenhum site ou programa com som agora.</div>'}${mix.err ? `<p class="err">${esc(mix.err)}</p>` : ''}`);
  if (focus) $$('[data-mix-vol]').find((i) => i.dataset.mixVol === focus)?.focus();
}
function setMix(r, seq) {
  if (seq !== mixSeq) return; // chegou resposta de um ajuste mais antigo
  if (r.ok) { mix = { ...r.data.state, err: '' }; Object.assign(mixIcons, r.data.icons); } else mix.err = r.error;
  renderMix();
}
async function pollMix() {
  clearTimeout(mixT); if (!mixOpen) return;
  const seq = ++mixSeq; setMix(await jarvis.mixer('state'), seq);
  if (mixOpen) { clearTimeout(mixT); mixT = setTimeout(pollMix, 1500); }
}
function toggleMix(on = !mixOpen) {
  mixOpen = on; $('#mixBox').hidden = !on; $('#mixBtn').classList.toggle('on', on); $('#mixBtn').setAttribute('aria-expanded', on);
  if (on) { mixSeen.clear(); renderMix(); pollMix(); } else clearTimeout(mixT);
}
async function mixVol(key, v) {
  const g = key.startsWith('g:') && allGuests().find((x) => x.key === key);
  if (g) { guestVol.set(g.el, v); watchGuest(g.el); return jarvis.mixer('guest', g.el.getWebContentsId(), v); }
  const seq = ++mixSeq, r = await jarvis.mixer('vol', key, v); if (!mixDrag) setMix(r, seq);
}
async function mixMute(key) {
  const g = key.startsWith('g:') && allGuests().find((x) => x.key === key);
  if (g) { g.el.setAudioMuted(!g.el.isAudioMuted()); return renderMix(); }
  const cur = key === 'master' ? mix.master : mix.apps.find((a) => a.id === key), seq = ++mixSeq;
  setMix(await jarvis.mixer('mute', key, !cur?.mute), seq);
}
/** Trocou de página: o volume escolhido para aquele site continua. */
function watchGuest(el) {
  if (el.__vol) return; el.__vol = true;
  const again = () => { const v = guestVol.get(el); if (v != null && v !== 100) jarvis.mixer('guest', el.getWebContentsId(), v); };
  el.addEventListener('dom-ready', again); el.addEventListener('did-frame-finish-load', again);
}
$('#mixBtn').innerHTML = icon('volume');
$('#mixBtn').addEventListener('click', () => toggleMix());
let volT = 0, volAt = 0;
$('#mixBox').addEventListener('input', (e) => {
  const k = e.target.dataset.mixVol; if (!k) return;
  const v = +e.target.value; mixDrag = k;
  e.target.style.setProperty('--v', v + '%'); e.target.closest('.mix-row').querySelector('.n').textContent = v;
  clearTimeout(volT); const go = () => { volAt = Date.now(); mixVol(k, v); };
  if (Date.now() - volAt > 70) go(); else volT = setTimeout(go, 70);
});
$('#mixBox').addEventListener('change', async (e) => { const k = e.target.dataset.mixVol; if (!k) return; clearTimeout(volT); const v = +e.target.value; await mixVol(k, v); mixDrag = ''; pollMix(); });
$('#mixBox').addEventListener('click', (e) => { const b = e.target.closest('[data-mix-mute]'); if (b) mixMute(b.dataset.mixMute); });
document.addEventListener('pointerdown', (e) => { if (mixOpen && !e.target.closest('#mixBox, #mixBtn')) toggleMix(false); });
document.addEventListener('keydown', (e) => { if (mixOpen && e.key === 'Escape') { e.stopImmediatePropagation(); toggleMix(false); } }, true);
/** "volume do spotify em 30" */
async function volumeOf(name, v) {
  const n = norm(name); v = Math.max(0, Math.min(100, v));
  if (/^(geral|pc|computador|windows|tudo)$/.test(n)) { await mixVol('master', v); return true; }
  setMix(await jarvis.mixer('state'), ++mixSeq);
  const r = [...guestRows(), ...appRows()].find((x) => norm(x.name).includes(n) || norm(x.sub).includes(n)); if (!r) return false;
  await mixVol(r.key, v); return true;
}

// ---------------------------------------------------------------- conectar (acesso remoto)
// Guarda só ID, nome e programa. Senha nenhuma: quem pede é o próprio programa.
let conn = { open: false, apps: [], app: localStorage.getItem('conn.app') || '', id: '', name: '', msg: '', err: '', busy: false };
let connRec = []; try { connRec = JSON.parse(localStorage.getItem('conn.recent') || '[]'); } catch { /* começa vazio */ }
const connApp = (id) => conn.apps.find((a) => a.id === id);
const connIc = (a) => (a?.icon ? `<img src="${esc(a.icon)}" alt="">` : `<span class="svc-l">${letter(a?.name || '?')}</span>`);
const fmtId = (id) => (/^\d{9,10}$/.test(id) ? id.replace(/\B(?=(\d{3})+$)/g, ' ') : id);
function renderConn() {
  if (!conn.open) return;
  const on = conn.apps.filter((a) => a.installed), off = conn.apps.filter((a) => !a.installed), cur = connApp(conn.app);
  const foc = document.activeElement?.id;
  $('#connBox').innerHTML = `<form id="connForm"><h3>Conectar a um computador</h3>
    <div class="conn-apps" role="radiogroup" aria-label="Programa">${on.map((a) => `<button type="button" role="radio" aria-checked="${a.id === conn.app}" class="${a.id === conn.app ? 'on' : ''}" data-conn-app="${a.id}">${connIc(a)}<span>${esc(a.name)}</span></button>`).join('') || '<div class="empty"><span class="spin"></span></div>'}</div>
    <input id="connId" value="${esc(conn.id)}" placeholder="${esc(cur?.hint || 'ID do computador')}" aria-label="ID do computador" autocomplete="off" spellcheck="false">
    <input id="connName" value="${esc(conn.name)}" placeholder="Nome para lembrar (opcional)" aria-label="Nome" maxlength="40" autocomplete="off">
    ${cur && !cur.direct ? `<small>O ${esc(cur.name)} não recebe o ID pronto: eu abro e deixo o ID copiado, é só colar.</small>` : ''}
    ${conn.err ? `<p class="err" role="alert">${esc(conn.err)}</p>` : conn.msg ? `<p class="ok" role="status">${esc(conn.msg)}</p>` : ''}
    <button type="submit" class="btn primary" ${conn.busy || !cur ? 'disabled' : ''}>${conn.busy ? 'Abrindo…' : 'Conectar'}</button></form>
    ${connRec.length ? `<div class="mix-sep">Recentes</div>${connRec.map((r, i) => `<div class="conn-row"><button type="button" data-conn-rec="${i}" title="Conectar de novo">${connIc(connApp(r.app))}<span class="txt"><b>${esc(r.name || fmtId(r.id))}</b><small>${esc([r.name && fmtId(r.id), connApp(r.app)?.name].filter(Boolean).join(' · '))}</small></span></button><button type="button" class="hbtn" data-conn-del="${i}" title="Tirar da lista" aria-label="Tirar ${esc(r.name || r.id)} da lista">${icon('close')}</button></div>`).join('')}` : ''}
    ${off.length ? `<div class="mix-sep">Não instalados (baixar)</div><div class="conn-off">${off.map((a) => `<button type="button" data-conn-site="${esc(a.site)}">${esc(a.name)}</button>`).join('')}</div>` : ''}`;
  if (foc === 'connId' || foc === 'connName') $('#' + foc).focus();
}
async function openConn(id, app) {
  conn = { ...conn, open: true, msg: '', err: '', id: id || '', name: '' };
  toggleMix(false); $('#connBox').hidden = false; $('#connBtn').classList.add('on'); $('#connBtn').setAttribute('aria-expanded', true);
  renderConn(); $('#connId').focus();
  const r = await jarvis.remoteList(); if (!r.ok) conn.err = r.error; else conn.apps = r.data;
  if (app) conn.app = app;
  if (!connApp(conn.app)?.installed) conn.app = conn.apps.find((a) => a.installed)?.id || '';
  renderConn();
  const ic = await jarvis.remoteIcons().catch(() => ({})); // troca só as figuras, sem mexer no que está sendo digitado
  for (const a of conn.apps) if (ic[a.id]) a.icon = ic[a.id];
  for (const b of $$('#connBox [data-conn-app], #connBox [data-conn-rec]')) {
    const a = connApp(b.dataset.connApp || connRec[+b.dataset.connRec]?.app);
    if (a?.icon) b.firstElementChild.outerHTML = connIc(a);
  }
}
function closeConn() { conn.open = false; $('#connBox').hidden = true; $('#connBtn').classList.remove('on'); $('#connBtn').setAttribute('aria-expanded', false); }
async function doConn(app, id, name) {
  if (conn.busy) return; conn = { ...conn, busy: true, err: '', msg: '' }; renderConn();
  const r = await jarvis.remoteConnect(app, id); conn.busy = false;
  if (!r.ok) { conn.err = r.error; renderConn(); return $('#connId')?.focus(); }
  const old = connRec.find((x) => x.app === app && x.id === r.data.id);
  connRec = [{ app, id: r.data.id, name: name || old?.name || '' }, ...connRec.filter((x) => x !== old)].slice(0, 12);
  localStorage.setItem('conn.recent', JSON.stringify(connRec)); localStorage.setItem('conn.app', app); conn.app = app;
  conn.msg = r.data.copy ? 'ID copiado: cole no programa que abriu.' : `Abrindo o ${connApp(app)?.name || 'programa'}…`; conn.id = conn.name = ''; renderConn();
  if (r.data.web) { closeConn(); webOpen(r.data.web); }
}
$('#connBtn').innerHTML = icon('connect');
$('#connBtn').addEventListener('click', () => (conn.open ? closeConn() : openConn()));
$('#connBox').addEventListener('input', (e) => { if (e.target.id === 'connId') conn.id = e.target.value; if (e.target.id === 'connName') conn.name = e.target.value; });
$('#connBox').addEventListener('submit', (e) => { e.preventDefault(); doConn(conn.app, conn.id, conn.name.trim()); });
$('#connBox').addEventListener('click', (e) => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if (d.connApp) { conn.app = d.connApp; conn.err = ''; renderConn(); $('#connId').focus(); }
  if (d.connRec) { const r = connRec[+d.connRec]; doConn(r.app, r.id, r.name); }
  if (d.connDel) { connRec.splice(+d.connDel, 1); localStorage.setItem('conn.recent', JSON.stringify(connRec)); renderConn(); }
  if (d.connSite) { closeConn(); webOpen(d.connSite); }
});
document.addEventListener('pointerdown', (e) => { if (conn.open && !e.target.closest('#connBox, #connBtn')) closeConn(); });
document.addEventListener('keydown', (e) => { if (conn.open && e.key === 'Escape') { e.stopImmediatePropagation(); closeConn(); $('#connBtn').focus(); } }, true);
jarvis.onRemoteOpen(() => openConn());

// ---------------------------------------------------------------- VPN
let vpnI = { installed: true, profiles: [], states: [] }, vpnStates = [], vpnIp = null, vpnIpErr = '', vpnCountries = [], vpnErr = '', vpnNote = '', vpnQ = '', vpnBusy = '', vpnCc = localStorage.getItem('vpnCc') || '', vpnSig = '';
const VPN_TXT = { connecting: 'Conectando…', connected: 'Conectada', reconnecting: 'Reconectando…', error: 'Não conectou' };
const vpnOn = () => vpnStates.some((s) => s.state === 'connected');
const vpnOf = (id) => vpnStates.find((s) => s.id === id);
const fmtB = (n) => (n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${(n / 1073741824).toFixed(2).replace('.', ',')} GB`);
async function loadVpn() {
  const r = await jarvis.vpnInfo(); if (r.ok) { vpnI = r.data; vpnStates = r.data.states; } else vpnErr = r.error;
  renderVpn(); if (!vpnIp) loadIp();
  if (!vpnCountries.length && vpnI.installed) { const c = await jarvis.vpn('countries'); if (c.ok) { vpnCountries = c.data; renderVpn(); } }
}
async function loadIp() { vpnIpErr = ''; const r = await jarvis.vpn('ip'); if (r.ok) vpnIp = r.data; else vpnIpErr = 'Não consegui consultar o IP agora.'; renderVpn(); }
jarvis.onVpn((list) => {
  const before = vpnStates; vpnStates = list;
  for (const s of list) {
    const old = before.find((x) => x.id === s.id);
    if (s.state === 'connected' && old?.state !== 'connected') showActivity({ glyph: 'vpn', app: 'VPN', title: s.gate ? 'Seu IP está oculto' : `${s.name} conectada`, body: s.error || (s.gate ? s.name.replace('IP oculto · ', 'Saindo por: ') : '') }, 4000);
    if (s.state === 'error' && old && old.state !== 'error') showActivity({ glyph: 'warn', app: 'VPN', title: s.name, body: s.error, onClick: () => expand('vpn') }, 8000);
    if (s.need && !old?.need && currentTab !== 'vpn') showActivity({ glyph: 'vpn', app: 'VPN', title: s.name, body: 'Precisa do seu usuário e senha.', onClick: () => expand('vpn') }, 9000);
  }
  const sig = list.map((s) => s.id + (s.state === 'connected')).join(); // só consulta o IP quando algo conectou ou caiu
  if (sig !== vpnSig) { vpnSig = sig; vpnIp = null; if (currentTab === 'vpn') setTimeout(loadIp, 1200); renderStatus(); renderCompact(); }
  renderVpn();
});
function needForm(s) {
  const n = s.need; if (!n) return '';
  const pass = (l, name = 'pass', show) => `<label>${l}<input name="${name}" type="${show ? 'text' : 'password'}" autocomplete="off"></label>`;
  return `<form class="vpn-need" data-need="${s.id}">${n.text ? `<p class="${/recusad/.test(n.text) ? 'err' : 'muted'}">${esc(n.text)}</p>` : ''}${n.kind === 'otp' ? pass('Código de verificação', 'otp', n.echo) : n.kind === 'key' ? pass('Senha do certificado') : `<label>Usuário<input name="user" value="${esc(n.user)}" autocomplete="off" spellcheck="false"></label>${pass('Senha')}${n.otp ? pass(esc(n.otp), 'otp', n.echo) : ''}`}
    ${n.kind === 'otp' ? '' : '<label class="check"><input type="checkbox" name="save" checked>Lembrar neste PC (criptografado)</label>'}<div class="row"><button class="btn small primary" type="submit">Entrar</button><button class="btn small ghost" type="button" data-vpn-off="${s.id}">Cancelar</button></div></form>`;
}
function vpnRow(p) {
  const s = vpnOf(p.id), on = s && s.state !== 'error', sub = s ? [VPN_TXT[s.state], s.ip, s.state === 'connected' ? `↓ ${fmtB(s.inB)} ↑ ${fmtB(s.outB)}` : ''].filter(Boolean).join(' · ') : [p.imported ? 'Importado' : p.folder && p.folder !== p.name ? p.folder : '', p.saved ? 'senha salva' : ''].filter(Boolean).join(' · ') || 'Desligada';
  return `<div class="vpn-p ${s?.state || ''}"><div class="vpn-l"><span class="vdot"></span><div class="txt"><div class="t">${esc(p.name)}</div><div class="s">${esc(sub)}</div></div>
    ${!on && p.saved ? `<button type="button" class="link" data-vpn-forget="${p.id}">Esquecer senha</button>` : ''}${!on && p.imported ? `<button type="button" class="hbtn" data-vpn-rm="${p.id}" title="Remover perfil">${icon('trash')}</button>` : ''}
    <button type="button" class="btn small ${on ? 'ghost' : ''}" ${on ? `data-vpn-off="${p.id}">Desligar` : `data-vpn-on="${p.id}">Conectar`}</button></div>${s?.error ? `<p class="err">${esc(s.error)}</p>` : ''}${s ? needForm(s) : ''}</div>`;
}
function renderVpn() {
  if (currentTab !== 'vpn') return;
  const act = document.activeElement, typing = act?.closest?.('.vpn-need, .vpn-find') && act.tagName === 'INPUT';
  const g = vpnOf('gate'), gOn = g && g.state !== 'error';
  fillRow($('#vpnTop'), `<div class="panel vpn-ip"><h3>Seu IP na internet</h3><div class="ip">${vpnIp ? esc(vpnIp.ip) : vpnIpErr ? '—' : '…'}</div><div class="muted">${vpnIp ? esc([vpnIp.place, vpnIp.isp].filter(Boolean).join(' · ')) : esc(vpnIpErr || 'Consultando')}</div><div class="vpn-tag ${g?.state === 'connected' ? 'ok' : ''}">${g?.state === 'connected' ? `${icon('check')}IP oculto` : 'IP real visível'}</div></div>
    <div class="panel vpn-hide"><h3>Ocultar meu IP</h3><p class="muted">Usa servidores gratuitos do VPN Gate, mantidos por voluntários. Serve para trocar de IP ou de país. Os voluntários guardam registros de acesso: não use para banco, senhas ou trabalho.</p>
      <div class="row"><select id="vpnCc" aria-label="País" ${gOn ? 'disabled' : ''}><option value="">Mais rápido</option>${vpnCountries.map((c) => `<option value="${c.cc}" ${c.cc === vpnCc ? 'selected' : ''}>${esc(c.name)} (${c.servers})</option>`).join('')}</select>
      ${gOn ? `<button type="button" class="btn ghost" data-vpn-off="gate">${g.state === 'connected' ? 'Mostrar meu IP' : 'Cancelar'}</button><span class="muted">${esc([VPN_TXT[g.state], g.name.replace('IP oculto · ', '')].join(' '))}</span>` : `<button type="button" class="btn primary" data-vpn-hide ${vpnI.installed && !vpnBusy ? '' : 'disabled'}>${vpnBusy === 'gate' ? 'Procurando servidor…' : 'Ocultar IP'}</button>`}</div>${g?.error ? `<p class="err">${esc(g.error)}</p>` : ''}</div>`);
  const k = norm(vpnQ), list = vpnI.profiles.filter((p) => !k || norm(p.name + ' ' + (p.folder || '')).includes(k)), rank = (p) => (vpnOf(p.id) ? 0 : 1);
  $('#vpnMissing').hidden = vpnI.installed;
  $('#vpnCount').textContent = vpnI.profiles.length || '';
  const note = [vpnErr && `<p class="err">${esc(vpnErr)}</p>`, vpnNote && `<p class="muted">${esc(vpnNote)}</p>`].filter(Boolean).join('');
  fillRow($('#vpnMsg'), note);
  if (typing && act.closest('.vpn-need') && act.value !== act.defaultValue) return; // não apaga o que está sendo digitado
  fillRow($('#vpnList'), [...list].sort((a, b) => rank(a) - rank(b)).map(vpnRow).join('') || `<div class="empty">${vpnI.profiles.length ? 'Nenhuma VPN com esse nome.' : 'Nenhum perfil ainda. Importe o arquivo .ovpn que o cliente mandou.'}</div>`);
  if (!typing) $('#vpnList .vpn-need input')?.focus();
}
async function vpnDo(act, id, v) { vpnErr = ''; const r = await jarvis.vpn(act, id, v); if (!r.ok) vpnErr = r.error; return r; }
async function vpnHide(cc = vpnCc) { vpnBusy = 'gate'; renderVpn(); const r = await vpnDo('hide', cc); vpnBusy = ''; renderVpn(); return r; }
async function vpnImport(paths) {
  const r = await vpnDo('import', '', paths);
  if (r.ok && r.data.length) { const cut = r.data.flatMap((x) => x.removed); vpnNote = `${r.data.length === 1 ? `“${r.data[0].name}” importado.` : `${r.data.length} perfis importados.`}${cut.length ? ` Tirei do perfil o que rodaria programas no seu PC (${[...new Set(cut)].join(', ')}).` : ''}`; }
  await loadVpn();
}
$('#vpnQ').addEventListener('input', (e) => { vpnQ = e.target.value; renderVpn(); });
$('#vpnImport').addEventListener('click', () => { pinned = true; vpnImport(); });
$('.tab[data-tab="vpn"]').addEventListener('click', async (e) => {
  const on = (s) => e.target.closest(`[data-vpn-${s}]`); let b;
  if ((b = on('on'))) { vpnNote = ''; await vpnDo('connect', b.dataset.vpnOn); renderVpn(); }
  else if ((b = on('off'))) { await vpnDo('disconnect', b.dataset.vpnOff); renderVpn(); }
  else if (on('hide')) vpnHide();
  else if ((b = on('forget'))) { await vpnDo('forget', b.dataset.vpnForget); loadVpn(); }
  else if ((b = on('rm'))) { if (!b.dataset.sure) { b.dataset.sure = '1'; b.classList.add('sure'); b.title = 'Clique de novo para remover'; return; } await vpnDo('remove', b.dataset.vpnRm); loadVpn(); }
  else if ((b = on('install'))) { b.disabled = true; b.textContent = 'Instalando… pode levar alguns minutos'; const r = await vpnDo('install'); b.disabled = false; b.textContent = 'Instalar o OpenVPN'; if (r.ok) loadVpn(); else renderVpn(); }
});
$('.tab[data-tab="vpn"]').addEventListener('change', (e) => { if (e.target.id === 'vpnCc') { vpnCc = e.target.value; localStorage.setItem('vpnCc', vpnCc); } });
$('#vpnList').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target.closest('[data-need]'); if (!f) return;
  const v = Object.fromEntries(new FormData(f)); document.activeElement?.blur(); f.reset();
  await vpnDo('reply', f.dataset.need, v); renderVpn();
});

// ---------------------------------------------------------------- soltar arquivos, pastas, projetos e links
// Página aberta embaixo (WhatsApp, e-mail…): a área de soltar fica só em cima, para a página receber o resto.
let dropOn = false, dropT = 0;
const DROP = [['open', 'web', 'Abrir aqui dentro', 'Numa aba do Jarvis'], ['note', 'notes', 'Guardar num notebook', ''], ['apps', 'apps', 'Adicionar aos Apps', 'Vira um atalho']];
const dropNb = () => nb || nbs.find((n) => n.id === localStorage.getItem('nbLast')) || nbs[0];
function showDrop() {
  if (dropOn) return; dropOn = true;
  const closed = state !== 'expanded', slim = !closed && (!!currentGuest()?.[0] || currentTab === 'apps');
  const target = dropNb(); DROP[1][3] = target ? `Em “${target.name}”` : 'Cria um notebook novo';
  $('#dropHint').innerHTML = DROP.map(([k, ic, t, s]) => `<div class="dz" data-drop="${k}">${icon(ic)}<b>${t}</b><span>${esc(s)}</span></div>`).join('');
  island.classList.toggle('drop-slim', slim); island.classList.add('dragging');
  if (closed) { pinned = true; expand(); }
}
function hideDrop() { dropOn = false; clearTimeout(dropT); island.classList.remove('dragging', 'drop-slim'); $$('.dz.on, .tile.drop-target').forEach((z) => z.classList.remove('on', 'drop-target')); }
const armDrop = () => { clearTimeout(dropT); dropT = setTimeout(hideDrop, 700); }; // sem novos eventos: o arraste saiu da janela ou entrou numa página
const carries = (e) => [...(e.dataTransfer?.types || [])].some((t) => ['Files', 'text/uri-list', 'text/plain'].includes(t));
document.addEventListener('dragenter', (e) => { if (!carries(e)) return; e.preventDefault(); showDrop(); armDrop(); });
document.addEventListener('dragover', (e) => {
  if (!carries(e)) return; e.preventDefault(); showDrop();
  armDrop();
  const z = e.target.closest?.('.dz'), tile = e.target.closest?.('[data-app]');
  $$('.dz').forEach((x) => x.classList.toggle('on', x === z)); $$('.tile.drop-target').forEach((t) => t.classList.remove('drop-target'));
  if (tile) tile.classList.add('drop-target');
  e.dataTransfer.dropEffect = 'copy';
});
document.addEventListener('dragend', hideDrop);
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  const tile = e.target.closest?.('[data-app]'), zone = e.target.closest?.('[data-drop]')?.dataset.drop || (currentTab === 'apps' ? 'apps' : currentTab === 'notes' && noteView === 'mine' ? 'note' : 'open');
  let files = [...e.dataTransfer.files].map((f) => jarvis.pathForFile(f)).filter(Boolean);
  const raw = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '';
  const urls = [...new Set(raw.split(/\r?\n/).map((u) => u.trim()).filter((u) => /^https?:\/\/\S+$/i.test(u)))];
  if (urls.length) files = files.filter((f) => !/\.url$/i.test(f)); // link do navegador também chega como atalho
  const text = e.dataTransfer.getData('text/plain').trim();
  hideDrop();
  if (tile && files.length) { const r = await jarvis.launchApp(tile.dataset.app, files); if (!r.ok) showActivity({ glyph: 'warn', title: 'Não abriu', body: r.error }); return; }
  if (!files.length && !urls.length && !(zone === 'note' && text)) return;
  pinned = true;
  if (zone === 'apps') { apps = await jarvis.addApps([...files, ...urls]); renderApps(); return showTab('apps'); }
  if (zone === 'note') {
    const names = files.map((f) => f.split(/[\\/]/).pop());
    showTab('notes'); openNotes('mine');
    if (!nb) { const t = dropNb(); if (t) await openNb(t.id); else await newNb(names[0]?.replace(/\.\w+$/, '') || 'Novo notebook'); }
    if (!files.length && !urls.length) { setNb(await nbCall('text', nb.id, text)); return renderNb(); }
    return nbAddTo(files, urls);
  }
  const ovpn = files.filter((f) => /\.ovpn$/i.test(f)); // perfil de VPN vai para a aba VPN
  if (ovpn.length) { showTab('vpn'); await vpnImport(ovpn); files = files.filter((f) => !ovpn.includes(f)); }
  const progs = files.filter((f) => /\.(lnk|exe|appref-ms|msi|bat|cmd|desktop|AppImage)$/i.test(f));
  if (progs.length) { apps = await jarvis.addApps(progs); renderApps(); showTab('apps'); files = files.filter((f) => !progs.includes(f)); } // programa não abre por dentro: vira atalho
  const meet = urls.find((u) => /teams\.(microsoft|live)\.com\/(l\/meetup-join|meet)|teams\.cloud\.microsoft/i.test(u)), tm = accts.find((a) => a.svc === 'teams');
  if (meet && tm) { openChat(tm.id); wv[tm.id].loadURL(meet).catch(() => {}); return; }
  if (files.length) openDocs(files);
  urls.forEach((u) => webOpen(u));
});
