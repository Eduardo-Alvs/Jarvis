// Entra antes dos scripts do site: aplica as regras do bloqueador e esconde os espaços de anúncio que aparecem depois.
const { ipcRenderer, webFrame } = require('electron');

if (window === window.top && /^https?:$/.test(location.protocol)) {
  const css = (s) => { if (s) webFrame.insertCSS(s, { cssOrigin: 'user' }); };
  const r = ipcRenderer.sendSync('adblock:start', location.href);
  if (r) {
    css(r.styles);
    // cada regra no próprio escopo: soltas, as funções de uma sobrescrevem as da outra e a página trava
    for (const s of r.scripts) webFrame.executeJavaScript(`(() => {${s}\n})()`).catch(() => {});
    const seen = new Set();
    let timer = 0;
    const scan = async (root) => {
      const classes = [], ids = [], hrefs = [];
      const take = (v, list, k) => { if (v && !seen.has(k + v)) { seen.add(k + v); list.push(v); } };
      for (const el of root.querySelectorAll('[id],[class],a[href]')) {
        take(el.id, ids, '#'); el.classList.forEach((c) => take(c, classes, '.'));
        if (el.tagName === 'A') take(el.getAttribute('href'), hrefs, '>');
      }
      if (classes.length || ids.length || hrefs.length) css(await ipcRenderer.invoke('adblock:dom', location.href, { classes, ids, hrefs }));
    };
    window.addEventListener('DOMContentLoaded', () => {
      scan(document);
      new MutationObserver(() => { timer ||= setTimeout(() => { timer = 0; scan(document); }, 700); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'id'] });
    }, { once: true });
  }
}
