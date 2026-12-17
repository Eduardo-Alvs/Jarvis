// Extensão "Bloqueador de anúncios": motor da Ghostery com as listas do EasyList e do uBlock Origin.
// Vale para as sessões do navegador do Jarvis (a música e as IAs usam a mesma). Contas de chat e e-mail ficam de fora.
const fs = require('fs');
const path = require('path');
const { ipcMain, net } = require('electron');

const DAY = 86400000, PRELOAD = path.join(__dirname, 'adblock-preload.js');
let opt = null, lib = null, engine = null, loading = null, error = '', at = 0;
const sessions = [], page = new Map(); // id da página -> { host, n }

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const domainOf = (h) => h.split('.').slice(-2).join('.');
const conf = () => opt.conf();
const allowed = (host) => conf().off.includes(host); // a pessoa desligou neste site

const file = () => path.join(opt.dir, 'adblock.bin');
async function build() {
  const engineNew = await lib.FiltersEngine.fromPrebuiltAdsAndTracking((u) => net.fetch(u).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r; }));
  fs.writeFileSync(file() + '.tmp', engineNew.serialize()); fs.renameSync(file() + '.tmp', file());
  engine = engineNew; at = Date.now();
}
/** Usa a cópia do disco na hora e renova por trás quando passa de um dia. */
function load() {
  return (loading ||= (async () => {
    error = ''; lib ||= require('@ghostery/adblocker');
    if (!engine) try { at = fs.statSync(file()).mtimeMs; engine = lib.FiltersEngine.deserialize(fs.readFileSync(file())); } catch { engine = null; at = 0; /* primeira vez ou versão nova do motor */ }
    if (!engine) await build(); else if (Date.now() - at > DAY) build().catch(() => {});
  })().catch((e) => { error = 'Não consegui baixar as listas. Confira a internet e tente de novo.'; console.warn('[anúncios]', e.message); }).finally(() => { loading = null; opt.onState(); }));
}

function blocked(d) {
  if (d.resourceType === 'mainFrame') return null;
  const src = d.webContents && !d.webContents.isDestroyed() ? d.webContents.getURL() : d.referrer;
  if (allowed(hostOf(src))) return null;
  const r = engine.match(lib.Request.fromRawDetails({ requestId: String(d.id), sourceUrl: src || d.referrer, type: d.resourceType || 'other', url: d.url }));
  return r.redirect ? { redirectURL: r.redirect.dataUrl } : r.match ? { cancel: true } : null;
}
/** O Electron aceita um só filtro por sessão: rastreadores dos modos privados e anúncios passam pelo mesmo. */
function hook(s) {
  const on = conf().on && !!engine;
  if (on && !s.preload) s.preload = s.ses.registerPreloadScript({ type: 'frame', filePath: PRELOAD });
  if (!on && s.preload) { s.ses.unregisterPreloadScript(s.preload); s.preload = ''; }
  if (!on && !s.track) return s.ses.webRequest.onBeforeRequest(null);
  s.ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    let out = null;
    try {
      if (d.resourceType === 'mainFrame' && d.webContentsId) page.set(d.webContentsId, { n: 0 });
      out = s.track?.(d) ? { cancel: true } : on ? blocked(d) : null;
      if (out && d.webContentsId) { const p = page.get(d.webContentsId) || { n: 0 }; p.n++; page.set(d.webContentsId, p); }
    } catch { /* na dúvida, deixa passar */ }
    cb(out || {});
  });
}
const apply = () => sessions.forEach(hook);

function cosmetics(url, dom) {
  if (!conf().on || !engine) return null;
  const hostname = hostOf(url) && new URL(url).hostname; if (!hostname || allowed(hostOf(url))) return null;
  const first = !dom;
  const r = engine.getCosmeticsFilters({ url, hostname, domain: lib.Request.fromRawDetails({ url, sourceUrl: url, type: 'document' }).domain || domainOf(hostname), classes: dom?.classes, ids: dom?.ids, hrefs: dom?.hrefs,
    getBaseRules: first, getInjectionRules: first, getExtendedRules: false, getRulesFromHostname: first, getRulesFromDOM: !first });
  return r.active === false ? null : { styles: r.styles, scripts: first ? r.scripts : [] };
}
const mine = (e) => sessions.some((s) => s.ses === e.sender.session);

function init(o) {
  opt = o;
  ipcMain.on('adblock:start', (e, url) => { let r = null; try { if (mine(e)) r = cosmetics(String(url)); } catch { /* sem regras */ } e.returnValue = r; });
  ipcMain.handle('adblock:dom', (e, url, dom) => { try { return mine(e) ? cosmetics(String(url), dom || {})?.styles || '' : ''; } catch { return ''; } });
}
const add = (ses, track) => { const s = { ses, track, preload: '' }; sessions.push(s); hook(s); };
async function start() { if (!conf().on) return; await load(); apply(); }
setInterval(() => { if (opt && conf().on && engine && Date.now() - at > DAY) build().catch(() => {}); }, 3 * 3600000).unref();

/** Estado para a tela; id é o da página aberta. */
const state = (id) => ({ on: !!conf().on, ready: !!engine, loading: !!loading, error, at, off: conf().off, count: page.get(id)?.n || 0 });
async function set(patch) {
  const c = conf();
  if (typeof patch.on === 'boolean') c.on = patch.on;
  if (patch.site) { const h = hostOf('https://' + patch.site); if (h) c.off = patch.block ? c.off.filter((x) => x !== h) : [...new Set([...c.off, h])].slice(-300); }
  opt.save();
  if (c.on && !engine) await load();
  if (c.on && !engine) { c.on = false; opt.save(); }
  apply();
}
module.exports = { init, add, start, state, set };
