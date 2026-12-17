/* Carregado por último: liga tudo depois que os outros arquivos já existem. */
// ---------------------------------------------------------------- início
(async () => {
  paintIcons();
  cfg = await jarvis.getConfig();
  apps = cfg.apps || [];
  applyConfig();
  renderWinBtns();
  initGuests();
  renderApps(); renderNotifs(); renderMusic(); renderBot(); initMusicSearch();
  mini = !!cfg.ui?.mini; renderMiniBtn(); if (mini) { winW = winH = 0; setState('mini'); }
  showTab('home');
  tick();
  loadWeather(); loadExt();
  loadBt();
  loadServiceIcons();
  setInterval(loadBt, 60000);
  loadMarket(); loadWallet(); loadAgenda(); loadWebInfo(); jarvis.nbList().then((r) => { if (r.ok) nbs = r.data; });
  setTimeout(probeCall, 4000);
  // só na primeira vez: a IA já funciona sem conta; entrar numa conta grátis tira o limite
  if (!localStorage.getItem('welcomed') && cfg.ai.provider === 'free') {
    localStorage.setItem('welcomed', '1');
    setTimeout(() => showActivity({ glyph: 'info', title: 'Olá, sou o Jarvis', body: 'Clique para conhecer o bot de IA. Ele já funciona; entrar numa conta grátis tira o limite.', onClick: () => { pinned = true; expand('bot'); selectAi('jarvis'); showBotConnect(true); } }, 8000), 1500);
  }
})();
