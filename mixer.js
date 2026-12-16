// Controle de áudio: volume geral, de cada programa e de cada site aberto dentro do Jarvis.
const path = require('path');
const readline = require('readline');
const { spawn, execFile } = require('child_process');

const WIN = process.platform === 'win32';
let proc = null, waiting = [], idle = null;
function start() {
  const p = proc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'mixer.ps1').replace('app.asar', 'app.asar.unpacked')], { windowsHide: true });
  readline.createInterface({ input: p.stdout }).on('line', (l) => { let j; try { j = JSON.parse(l); } catch { return; } waiting.shift()?.res(j); });
  p.stdin.on('error', () => {});
  p.on('exit', () => { if (proc === p) proc = null; waiting.splice(0).forEach((w) => w.rej(new Error('O controle de áudio do Windows parou.'))); });
}
function send(line) {
  if (!proc) start();
  clearTimeout(idle); idle = setTimeout(stop, 120000); // ninguém mexendo: fecha o processo
  return new Promise((res, rej) => {
    const w = { res, rej }; waiting.push(w); proc.stdin.write(line + '\n');
    setTimeout(() => { if (waiting.includes(w)) { rej(new Error('O controle de áudio do Windows não respondeu.')); stop(); } }, 15000);
  });
}
function stop() { clearTimeout(idle); proc?.kill(); proc = null; }

const run = (args) => new Promise((res, rej) => execFile('pactl', args, { timeout: 4000, env: { ...process.env, LC_ALL: 'C' } }, (e, out) => (e ? rej(new Error('Instale o pactl (PulseAudio ou PipeWire) para controlar o volume.')) : res(out))));
const pct = (v) => Math.round(Math.max(...Object.values(v || {}).map((x) => parseInt(x.value_percent, 10) || 0), 0));
async function linux(act, id, v) {
  const inputs = async () => JSON.parse(await run(['-f', 'json', 'list', 'sink-inputs']) || '[]');
  const key = (s) => String(s.properties?.['application.process.binary'] || s.properties?.['application.name'] || s.index).toLowerCase();
  if (act === 'vol' || act === 'mute') {
    const val = act === 'vol' ? v + '%' : v ? '1' : '0';
    if (id === 'master') await run([`set-sink-${act === 'vol' ? 'volume' : 'mute'}`, '@DEFAULT_SINK@', val]);
    else for (const s of await inputs()) if (key(s) === id) await run([`set-sink-input-${act === 'vol' ? 'volume' : 'mute'}`, String(s.index), val]);
  }
  const apps = {};
  for (const s of await inputs()) apps[key(s)] ||= { id: key(s), name: s.properties?.['application.name'] || key(s), path: '', active: !s.corked, vol: pct(s.volume), mute: s.mute };
  return { master: { vol: parseInt(((await run(['get-sink-volume', '@DEFAULT_SINK@'])).match(/(\d+)%/) || [])[1], 10) || 0, mute: /yes/.test(await run(['get-sink-mute', '@DEFAULT_SINK@'])) }, apps: Object.values(apps) };
}
const num = (v) => Math.max(0, Math.min(100, Math.round(+v || 0)));
const safe = (id) => String(id).replace(/[\t\r\n]/g, '');
const state = () => (WIN ? send('state') : linux('state'));
const setVol = (id, v) => (WIN ? send(`vol\t${safe(id)}\t${num(v)}`) : linux('vol', safe(id), num(v)));
const setMute = (id, on) => (WIN ? send(`mute\t${safe(id)}\t${on ? 1 : 0}`) : linux('mute', safe(id), on));

// Sites de dentro do Jarvis: o volume escolhido multiplica o do próprio site (o controle dele continua valendo)
const GUEST = String.raw`((f) => {
  const P = HTMLMediaElement.prototype;
  let J = window.__jVol;
  if (!J) {
    const d = Object.getOwnPropertyDescriptor(P, 'volume'), want = new WeakMap(), play = P.play, seen = new Set();
    J = window.__jVol = { f: 1, fix(el) { if (!want.has(el)) want.set(el, d.get.call(el)); d.set.call(el, want.get(el) * J.f); seen.add(el); }, all() { new Set([...seen, ...document.querySelectorAll('video,audio')]).forEach(J.fix); } };
    Object.defineProperty(P, 'volume', { configurable: true, enumerable: true, get() { return want.has(this) ? want.get(this) : d.get.call(this); },
      set(x) { if (!(x >= 0 && x <= 1)) return d.set.call(this, x); want.set(this, +x); d.set.call(this, x * J.f); } });
    P.play = function () { J.fix(this); return play.apply(this, arguments); };
    document.addEventListener('play', (e) => { if (e.target instanceof HTMLMediaElement) J.fix(e.target); }, true);
  }
  J.f = f; J.all(); return true;
})`;
const setGuest = (wc, v) => Promise.all(wc.mainFrame.framesInSubtree.map((f) => f.executeJavaScript(`${GUEST}(${num(v) / 100})`).catch(() => {})));

module.exports = { state, setVol, setMute, setGuest, stop };
