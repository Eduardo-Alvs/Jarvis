/* Aba Notas: Google Keep, notebooks do Jarvis (fontes + respostas com citação) e NotebookLM. */

// ---------------------------------------------------------------- páginas do Google
const NOTE_SITES = { keep: { name: 'Google Keep', url: 'https://keep.google.com/' }, notebooklm: { name: 'NotebookLM', url: 'https://notebooklm.google.com/' } };
const noteWv = {};
let noteView = localStorage.getItem('noteView') || 'keep'; // keep | mine | notebooklm
const noteGuest = () => (NOTE_SITES[noteView] ? [noteWv[noteView], $('#noteSlot')] : null);
function openNotes(view = noteView) {
  noteView = NOTE_SITES[view] || view === 'mine' ? view : 'keep'; localStorage.setItem('noteView', noteView);
  const site = NOTE_SITES[noteView];
  // quem já entrou com o Google em E-mail usa o mesmo login; senão, o do navegador do Jarvis
  if (site && !noteWv[noteView]) noteWv[noteView] = makeGuest(accts.find((a) => a.svc === 'google')?.part || WEB_PART, site.url);
  renderNoteSeg();
  $('#noteSlot').hidden = !site; $('#nbView').hidden = !!site; $('#noteReload').hidden = !site;
  if (site) { if (currentTab === 'notes') setTimeout(() => noteWv[noteView]?.focus(), 60); } else loadNbs();
  placeChat();
}
function renderNoteSeg() {
  fillRow($('#noteSeg'), [['keep', 'Keep'], ['mine', 'Meus notebooks'], ['notebooklm', 'NotebookLM']].map(([k, n]) => `<button type="button" data-note="${k}" class="${k === noteView ? 'on' : ''}">${k === 'mine' ? icon('notes') : svcImg(k, n)}<span class="nm">${n}</span></button>`).join(''));
}
$('#noteSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-note]'); if (b) openNotes(b.dataset.note); });
$('#noteReload').innerHTML = icon('refresh');
$('#noteReload').addEventListener('click', () => noteWv[noteView]?.reload());

// ---------------------------------------------------------------- notebooks
let nbs = [], nb = null, nbBusy = '', nbErrs = [], nbAdd = '', nbCite = null;
const NB_GUIDES = [['resumo', 'Resumo'], ['estudo', 'Guia de estudo'], ['faq', 'Perguntas frequentes'], ['acoes', 'Tarefas e decisões'], ['tempo', 'Linha do tempo']];
async function loadNbs() {
  const r = await jarvis.nbList(); if (r.ok) nbs = r.data;
  const last = localStorage.getItem('nbLast');
  if (!nb && last && nbs.some((x) => x.id === last)) return openNb(last);
  renderNb();
}
async function nbCall(act, id, a, b) {
  const r = await jarvis.nb(act, id, a, b);
  if (!r.ok) { nbErrs = [r.error]; return null; }
  nbErrs = r.data?.errors || [];
  return r.data?.nb || r.data;
}
function setNb(x) {
  if (!x?.id) return;
  nb = x; localStorage.setItem('nbLast', x.id);
  const meta = nbs.find((n) => n.id === x.id); if (meta) Object.assign(meta, { name: x.name, count: x.sources.length }); else nbs.unshift({ id: x.id, name: x.name, count: x.sources.length, created: Date.now() });
}
async function openNb(id) { nbCite = null; nbAdd = ''; setNb(await nbCall('open', id)); renderNb(); }
async function newNb(name) { const x = await nbCall('create', name || 'Novo notebook'); setNb(x); nbCite = null; renderNb(); return x; }
const nbSize = (n) => (n > 1500 ? `${Math.max(1, Math.round(n / 1800)).toLocaleString('pt-BR')} pág.` : 'curto');
const aiName = () => BOTS.find((b) => b.p === cfg.ai.provider)?.name || cfg.ai.provider;
function nbText(m, i) {
  return md(m.text).replace(/\[(\d+)\]/g, (t, n) => (m.cites?.[n] ? `<button type="button" class="cite" data-cite="${i}:${n}" title="${esc(m.cites[n].name)}">${n}</button>` : ''));
}
function renderNb() {
  const box = $('#nbView'), keep = $('#nbQ')?.value || '';
  if (!nb) {
    box.className = 'nb-home';
    box.innerHTML = `<div class="nb-intro"><h2>Notebooks</h2><p>Junte documentos, pastas, links e textos sobre um assunto e pergunte. As respostas usam só o que você colocou e mostram de onde saiu cada informação.</p></div>
      <div class="svc-grid">${`<button type="button" class="svc-card" data-nb-new>${icon('plus')}<span><b>Novo notebook</b><small>Um por projeto, cliente ou matéria</small></span></button>`}${nbs.map((n) => `<button type="button" class="svc-card" data-nb="${n.id}">${icon('notes')}<span><b>${esc(n.name)}</b><small>${n.count} ${n.count === 1 ? 'fonte' : 'fontes'}</small></span></button>`).join('')}</div>${nbErrs.length ? `<p class="err">${nbErrs.map(esc).join('<br>')}</p>` : ''}`;
    return;
  }
  const cite = nbCite && nb.chat[nbCite.i]?.cites?.[nbCite.n];
  box.className = 'nb';
  box.innerHTML = `<aside class="nb-src">
      <div class="nb-hd"><button type="button" class="hbtn" data-nb-home title="Todos os notebooks">${icon('back')}</button><input id="nbName" value="${esc(nb.name)}" maxlength="60" aria-label="Nome do notebook"><button type="button" class="hbtn" data-nb-del title="Apagar notebook">${icon('trash')}</button></div>
      <div class="nb-add"><button type="button" class="btn small" data-nb-add="files">Arquivos</button><button type="button" class="btn small" data-nb-add="folder">Pasta</button><button type="button" class="btn small" data-nb-add="url">Link</button><button type="button" class="btn small" data-nb-add="text">Texto</button></div>
      ${nbAdd ? `<form id="nbAddForm" class="nb-form">${nbAdd === 'url' ? '<input name="v" placeholder="Cole o endereço da página ou PDF" spellcheck="false">' : '<textarea name="v" rows="6" placeholder="Cole o texto aqui"></textarea>'}<div class="row"><button class="btn small primary" type="submit">Adicionar</button><button class="btn small ghost" type="button" data-nb-add="">Cancelar</button></div></form>` : ''}
      ${nbErrs.length ? `<p class="err">${nbErrs.map(esc).join('<br>')}</p>` : ''}
      <div class="nb-list">${nb.sources.map((s) => `<div class="nb-s">${icon(s.kind === 'pasta' ? 'folder' : s.kind === 'link' ? 'web' : 'file')}<span class="txt"><span class="t" title="${esc(s.ref || s.name)}">${esc(s.name)}</span><span class="s">${esc([s.note, nbSize(s.chars)].filter(Boolean).join(' · '))}</span></span><button type="button" class="hbtn" data-nb-rm="${s.id}" title="Tirar do notebook">${icon('close')}</button></div>`).join('') || '<div class="empty">Nenhuma fonte ainda. Use os botões acima ou arraste arquivos, pastas e links para cá.</div>'}</div>
    </aside>
    <div class="nb-main">
      <div class="nb-guides">${NB_GUIDES.map(([k, l]) => `<button type="button" class="chip" data-nb-guide="${k}" ${nbBusy || !nb.sources.length ? 'disabled' : ''}>${l}</button>`).join('')}${nb.chat.length ? '<button type="button" class="link" data-nb-clear>Limpar conversa</button>' : ''}</div>
      <div class="bot-log" id="nbLog">${nb.chat.map((m, i) => `<div class="msg ${m.role}">${m.role === 'assistant' ? nbText(m, i) : esc(m.text)}${m.partial ? '<small class="muted">As fontes são maiores do que esta IA lê de uma vez: usei os trechos mais ligados à pergunta.</small>' : ''}</div>${nbCite?.i === i && cite ? `<div class="cite-box"><div class="p-head"><b>${esc(cite.name)}</b><button type="button" class="hbtn" data-cite-x title="Fechar trecho">${icon('close')}</button></div><p>${esc(cite.text)}</p></div>` : ''}`).join('')}${nbBusy ? `<div class="msg assistant typing">${esc(nbBusy)}</div>` : ''}${!nb.chat.length && !nbBusy ? `<div class="empty">${nb.sources.length ? 'Pergunte algo sobre as fontes ou escolha um dos botões acima.' : 'Adicione uma fonte para começar.'}</div>` : ''}</div>
      <form id="nbForm" class="field-row"><input id="nbQ" placeholder="Pergunte sobre as fontes" autocomplete="off"><button class="btn primary" type="submit" ${nbBusy ? 'disabled' : ''}>Perguntar</button></form>
      <p class="nb-note">As fontes ficam neste PC. Para responder, os trechos usados são enviados para a IA escolhida: ${esc(aiName())}.</p>
    </div>`;
  $('#nbQ').value = keep;
  if (nbCite) $('.cite-box', box)?.scrollIntoView({ block: 'nearest' }); else $('#nbLog').scrollTop = 1e9;
}
async function nbAddTo(paths, urls) {
  nbBusy = 'Lendo as fontes'; renderNb();
  const errs = [];
  if (paths.length) { setNb(await nbCall('files', nb.id, paths)); errs.push(...nbErrs); }
  for (const u of urls) { setNb(await nbCall('url', nb.id, u)); errs.push(...nbErrs); }
  nbBusy = ''; nbErrs = errs; renderNb();
}
async function nbAsk(q) {
  if (nbBusy || !nb) return;
  const id = nb.id; nbBusy = 'Lendo as fontes e escrevendo'; nbCite = null; nbErrs = [];
  if (q.question) nb.chat = [...nb.chat, { role: 'user', text: q.question }];
  renderNb();
  const x = await nbCall('ask', id, q); nbBusy = '';
  if (nb?.id !== id) return;
  if (x) setNb(x); else if (q.question) { nb.chat = nb.chat.slice(0, -1); renderNb(); $('#nbQ').value = q.question; return; }
  renderNb();
}
$('#nbView').addEventListener('click', async (e) => {
  const on = (s) => e.target.closest(`[data-${s}]`); let b;
  if ((b = on('nb'))) return openNb(b.dataset.nb);
  if (on('nb-new')) { await newNb(); $('#nbName')?.select(); return; }
  if (on('nb-home')) { nb = null; nbErrs = []; localStorage.removeItem('nbLast'); return renderNb(); }
  if ((b = on('nb-del'))) {
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.classList.add('sure'); b.title = 'Clique de novo para apagar'; return; }
    await jarvis.nb('remove', nb.id); nbs = nbs.filter((n) => n.id !== nb.id); nb = null; localStorage.removeItem('nbLast'); return renderNb();
  }
  if ((b = on('nb-add'))) {
    const k = b.dataset.nbAdd; nbErrs = [];
    if (k === 'files' || k === 'folder') { pinned = true; nbAdd = ''; const id = nb.id; nbBusy = 'Lendo as fontes'; const x = await nbCall('pick', id, k === 'folder'); nbBusy = ''; if (x) setNb(x); return renderNb(); }
    nbAdd = k; renderNb(); $('#nbAddForm [name=v]')?.focus(); return;
  }
  if ((b = on('nb-rm'))) { setNb(await nbCall('unsource', nb.id, b.dataset.nbRm)); return renderNb(); }
  if ((b = on('nb-guide'))) return nbAsk({ guide: b.dataset.nbGuide });
  if (on('nb-clear')) { nbCite = null; setNb(await nbCall('clear', nb.id)); return renderNb(); }
  if (on('cite-x')) { nbCite = null; return renderNb(); }
  if ((b = on('cite'))) { const [i, n] = b.dataset.cite.split(':'); nbCite = nbCite?.i === +i && nbCite.n === n ? null : { i: +i, n }; renderNb(); }
});
$('#nbView').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.target.id === 'nbForm') { const q = $('#nbQ').value.trim(); if (!q || nbBusy) return; $('#nbQ').value = ''; return nbAsk({ question: q }); }
  const v = e.target.elements.v.value.trim(); if (!v) return;
  $('.btn.primary', e.target).disabled = true;
  const x = await nbCall(nbAdd === 'url' ? 'url' : 'text', nb.id, v); if (x) { setNb(x); nbAdd = ''; }
  renderNb(); if (!x) $('#nbAddForm [name=v]').value = v;
});
$('#nbView').addEventListener('change', async (e) => { if (e.target.id === 'nbName' && nb) { setNb(await nbCall('rename', nb.id, e.target.value)); } });
$('#nbView').addEventListener('keydown', (e) => { if (e.target.id === 'nbName' && e.key === 'Enter') e.target.blur(); });
