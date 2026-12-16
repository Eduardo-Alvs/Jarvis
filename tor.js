// Rede Tor para as abas "Tor": usa o programa oficial do Tor Project (baixado só quando a pessoa pede, com o hash conferido).
// Enquanto o Tor não está pronto, a sessão dessas abas aponta para um proxy que não existe: nada sai pela internet normal.
const fs = require('fs');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const WIN = process.platform === 'win32';
const PLAT = WIN ? 'windows-x86_64' : process.arch === 'arm64' ? 'linux-aarch64' : 'linux-x86_64';
let dir, get, onState, proc = null, starting = null;
let st = { state: 'off', pct: 0, port: 0, error: '' }; // off | download | connecting | ready | error
const set = (p) => { st = { ...st, ...p }; onState({ ...st, installed: !!exe() }); };
function init(o) { ({ dir, get, onState } = o); }

function exe() {
  const bin = WIN ? 'tor.exe' : 'tor', home = process.env.USERPROFILE || process.env.HOME || '';
  return [path.join(dir, 'bundle', 'tor', bin), ...(WIN ? ['Desktop', 'OneDrive\\Desktop', 'AppData\\Local'].map((d) => path.join(home, d, 'Tor Browser', 'Browser', 'TorBrowser', 'Tor', bin)) : ['/usr/bin/tor', '/usr/sbin/tor'])].find((f) => fs.existsSync(f)) || '';
}
async function download() {
  set({ state: 'download', pct: 0, error: '' });
  const t = (ms) => ({ signal: AbortSignal.timeout(ms) });
  const v = (await (await get(`https://aus1.torproject.org/torbrowser/update_3/release/download-${WIN ? 'windows-x86_64' : PLAT}.json`, t(20000))).json()).version;
  if (!/^\d+(\.\d+)+$/.test(v)) throw new Error('Não consegui ver a versão atual do Tor.');
  const base = `https://dist.torproject.org/torbrowser/${v}/`, name = `tor-expert-bundle-${PLAT}-${v}.tar.gz`;
  const want = (await (await get(base + 'sha256sums-signed-build.txt', t(20000))).text()).split('\n').find((l) => l.trim().endsWith(name))?.trim().split(/\s+/)[0];
  if (!/^[a-f0-9]{64}$/.test(want || '')) throw new Error('Não achei a assinatura do Tor para este PC.');
  const r = await get(base + name, t(300000)); if (!r.ok) throw new Error('O site do Tor não respondeu.');
  const total = +r.headers.get('content-length') || 0, parts = []; let n = 0, last = 0;
  for await (const c of r.body) { parts.push(Buffer.from(c)); n += c.length; const p = total ? Math.floor(n / total * 100) : 0; if (p >= last + 4) { last = p; set({ pct: p }); } }
  const buf = Buffer.concat(parts);
  if (crypto.createHash('sha256').update(buf).digest('hex') !== want) throw new Error('O arquivo do Tor veio diferente do original, então não usei.');
  const tmp = path.join(dir, 'novo'), tgz = path.join(dir, 'tor.tar.gz');
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true }); fs.writeFileSync(tgz, buf);
  try { await new Promise((res, rej) => execFile(WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xzf', tgz, '-C', tmp], { windowsHide: true }, (e) => (e ? rej(new Error('Não consegui abrir o pacote do Tor.')) : res()))); }
  finally { fs.rmSync(tgz, { force: true }); }
  fs.rmSync(path.join(dir, 'bundle'), { recursive: true, force: true }); fs.renameSync(tmp, path.join(dir, 'bundle'));
}
const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
async function run() {
  const bin = exe(), port = await freePort(), data = path.join(dir, 'data'); fs.mkdirSync(data, { recursive: true, mode: 0o700 });
  const geo = path.join(dir, 'bundle', 'data');
  const args = ['--SocksPort', `127.0.0.1:${port}`, '--DataDirectory', data, '--ClientOnly', '1', '--Log', 'notice stdout', ...(fs.existsSync(path.join(geo, 'geoip')) ? ['--GeoIPFile', path.join(geo, 'geoip'), '--GeoIPv6File', path.join(geo, 'geoip6')] : [])];
  set({ state: 'connecting', pct: 0, error: '', port: 0 });
  await new Promise((res, rej) => {
    const p = proc = spawn(bin, args, { windowsHide: true, cwd: path.dirname(bin), env: WIN ? process.env : { ...process.env, LD_LIBRARY_PATH: path.dirname(bin) } });
    const t = setTimeout(() => { rej(new Error('A rede Tor não respondeu. Alguns provedores e empresas bloqueiam o Tor.')); p.kill(); }, 90000);
    p.stdout.on('data', (d) => { for (const m of String(d).matchAll(/Bootstrapped (\d+)%/g)) { set({ pct: +m[1] }); if (+m[1] === 100) { clearTimeout(t); set({ state: 'ready', port }); res(); } } });
    p.on('error', () => { clearTimeout(t); rej(new Error('Não consegui abrir o Tor.')); });
    p.on('exit', () => { clearTimeout(t); rej(new Error('O Tor fechou antes de conectar.')); if (proc === p) { proc = null; if (st.state === 'ready') set({ state: 'error', port: 0, error: 'A conexão com o Tor caiu. Recarregue para conectar de novo.' }); } });
  });
}
/** Liga a rede Tor (e baixa o programa, se a pessoa confirmou). */
function start(mayDownload) {
  if (st.state === 'ready') return Promise.resolve(st);
  if (!exe() && !mayDownload) return Promise.resolve(st);
  return starting ||= (async () => {
    try { if (!exe()) await download(); await run(); }
    catch (e) { set({ state: 'error', port: 0, error: /timeout|fetch|net::/i.test(e.name + e.message) ? 'Não consegui baixar o Tor agora. Confira a internet.' : e.message }); }
    finally { starting = null; }
    return st;
  })();
}
function stop() { const p = proc; proc = null; p?.kill(); st = { state: 'off', pct: 0, port: 0, error: '' }; }
module.exports = { init, start, stop, state: () => ({ ...st, installed: !!exe() }) };
