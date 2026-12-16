// Navegador padrão da pessoa: descobre qual é e traz os favoritos dele (leitura local, nada sai do PC).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const WIN = process.platform === 'win32';
const local = process.env.LOCALAPPDATA || '', roaming = process.env.APPDATA || '', conf = path.join(os.homedir(), '.config');
const BROWSERS = [
  { rx: /MSEdge|microsoft-edge/i, name: 'Microsoft Edge', win: [local, 'Microsoft/Edge/User Data'], linux: 'microsoft-edge' },
  { rx: /Brave/i, name: 'Brave', win: [local, 'BraveSoftware/Brave-Browser/User Data'], linux: 'BraveSoftware/Brave-Browser' },
  { rx: /Vivaldi/i, name: 'Vivaldi', win: [local, 'Vivaldi/User Data'], linux: 'vivaldi' },
  { rx: /OperaGX|Opera GX/i, name: 'Opera GX', win: [roaming, 'Opera Software/Opera GX Stable'], flat: true },
  { rx: /Opera/i, name: 'Opera', win: [roaming, 'Opera Software/Opera Stable'], linux: 'opera', flat: true },
  { rx: /Firefox/i, name: 'Firefox', firefox: true },
  { rx: /Chrome|chromium/i, name: 'Google Chrome', win: [local, 'Google/Chrome/User Data'], linux: 'google-chrome' },
];
const run = (cmd, args) => new Promise((res) => execFile(cmd, args, { windowsHide: true, timeout: 5000 }, (_e, out) => res(String(out || ''))));

async function defaultBrowser() {
  const id = WIN
    ? (await run('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'])).match(/ProgId\s+REG_SZ\s+(\S+)/)?.[1] || ''
    : (await run('xdg-settings', ['get', 'default-web-browser'])).trim();
  return BROWSERS.find((b) => b.rx.test(id)) || { name: 'navegador padrão' };
}
/** O Firefox guarda os favoritos num SQLite; lê uma cópia para não travar o navegador aberto. */
function firefoxBookmarks() {
  const root = WIN ? path.join(roaming, 'Mozilla/Firefox') : path.join(os.homedir(), '.mozilla/firefox'), dir = WIN ? path.join(root, 'Profiles') : root;
  const file = fs.readdirSync(dir).map((d) => path.join(dir, d, 'places.sqlite')).filter((f) => fs.existsSync(f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
  if (!file) return [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-ff-'));
  try {
    for (const x of ['', '-wal']) if (fs.existsSync(file + x)) fs.copyFileSync(file + x, path.join(tmp, 'p.sqlite' + x));
    const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(path.join(tmp, 'p.sqlite'));
    try { return db.prepare("SELECT b.title AS name, p.url AS url FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1 AND p.url LIKE 'http%' ORDER BY b.dateAdded DESC LIMIT 300").all().map((r) => ({ name: r.name || r.url, url: r.url, folder: '' })); } finally { db.close(); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
function readBookmarks(b) {
  if (b.firefox) return firefoxBookmarks();
  const root = WIN ? b.win && path.join(...b.win) : b.linux && path.join(conf, b.linux);
  if (!root) return [];
  let prof = 'Default';
  try { prof = JSON.parse(fs.readFileSync(path.join(root, 'Local State'), 'utf8')).profile?.last_used || prof; } catch { /* usa o Default */ }
  const file = [path.join(root, prof, 'Bookmarks'), path.join(root, 'Default', 'Bookmarks'), path.join(root, 'Bookmarks')].find((f) => fs.existsSync(f));
  if (!file) return [];
  const out = [];
  const walk = (n, folder) => {
    if (!n || out.length >= 300) return;
    if (n.type === 'url') { if (/^https?:/i.test(n.url)) out.push({ name: n.name || n.url, url: n.url, folder }); return; }
    (n.children || []).forEach((c) => walk(c, c.type === 'folder' ? c.name : folder));
  };
  const roots = JSON.parse(fs.readFileSync(file, 'utf8')).roots || {};
  walk(roots.bookmark_bar, ''); walk(roots.other, '');
  return out;
}
// navegadores instalados, para abrir a página fora do Jarvis
const PF = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], local].filter(Boolean), home = os.homedir();
const APPS = {
  chrome: PF.map((p) => path.join(p, 'Google/Chrome/Application/chrome.exe')), edge: PF.map((p) => path.join(p, 'Microsoft/Edge/Application/msedge.exe')), firefox: PF.map((p) => path.join(p, 'Mozilla Firefox/firefox.exe')),
  duckduckgo: [path.join(local, 'Microsoft/WindowsApps/DuckDuckGo.exe')], tor: ['Desktop', 'OneDrive/Desktop', 'AppData/Local'].map((d) => path.join(home, d, 'Tor Browser/Browser/firefox.exe')),
};
const LINUX = { chrome: ['google-chrome', 'google-chrome-stable', 'chromium'], edge: ['microsoft-edge'], firefox: ['firefox'], duckduckgo: [], tor: ['torbrowser-launcher'] };
const exists = (f) => { try { fs.lstatSync(f); return true; } catch { return false; } }; // o atalho da Microsoft Store não responde ao stat comum
const appOf = (k) => (WIN ? APPS[k] : (LINUX[k] || []).flatMap((n) => ['/usr/bin/', '/snap/bin/'].map((d) => d + n)))?.find(exists) || '';
const installed = () => Object.fromEntries(Object.keys(APPS).map((k) => [k, appOf(k)]).filter(([, f]) => f));
function openIn(k, url) {
  const f = appOf(k); if (!f) throw new Error('Esse navegador não está instalado.');
  if (!/^https?:\/\//i.test(url)) throw new Error('Esse endereço não abre num navegador.');
  require('child_process').spawn(f, [new URL(url).href], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}
async function info(mode) {
  const own = { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox' }[mode], def = await defaultBrowser();
  if (mode === 'duckduckgo' || mode === 'tor') return { name: def.name, bookmarks: [] };
  const from = BROWSERS.find((x) => x.name === own);
  try { const l = readBookmarks(from); if (l.length) return { name: def.name, from: own, bookmarks: l }; } catch { /* tenta o navegador padrão */ }
  if (mode !== 'chrome') return { name: def.name, bookmarks: [] };
  const b = def;
  let bookmarks = []; try { bookmarks = readBookmarks(b); } catch { /* sem favoritos */ }
  return { name: b.name, from: b.name, bookmarks };
}
module.exports = { info, installed, openIn };
