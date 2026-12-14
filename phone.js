// Servidor local para o celular: o QR abre esta página pelo Wi-Fi.
// Tudo protegido por um token aleatório e aceito só da rede local.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|fe80:)/i;

function lanIp() {
  const cands = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (/vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Bluetooth/i.test(name)) continue;
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const score = /^192\.168\./.test(a.address) ? 3 : /^10\./.test(a.address) ? 2 : 1;
      cands.push({ ip: a.address, score: score + (/wi-?fi|wlan|ethernet/i.test(name) ? 1 : 0) });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  return cands[0]?.ip || '127.0.0.1';
}

function safeName(n) {
  return (path.basename(String(n || 'arquivo')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120)) || 'arquivo';
}

function start(ctx) {
  let port = 47800;
  const server = http.createServer(async (req, res) => {
    const remote = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (!PRIVATE.test(remote)) { res.writeHead(403); return res.end(); }
    const url = new URL(req.url, 'http://x');
    const m = url.pathname.match(/^\/(p|api)\/([a-f0-9]{32})(?:\/([\w-]+))?\/?$/);
    const token = ctx.token();
    if (!m || m[2].length !== token.length || !crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(token))) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Jarvis: QR antigo ou inválido. Gere um novo no PC.');
    }
    const json = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    const body = () => new Promise((resolve) => {
      let b = ''; req.on('data', (d) => { b += d; if (b.length > 1e6) req.destroy(); });
      req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
    });
    try {
      if (m[1] === 'p') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(PAGE);
      }
      const action = m[3];
      if (req.method === 'GET' && action === 'state') return json(200, ctx.state());
      if (req.method === 'GET' && action === 'art') {
        const art = ctx.art();
        if (!art) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=3600' });
        return res.end(Buffer.from(art, 'base64'));
      }
      if (req.method !== 'POST') return json(405, { ok: false });
      if (action === 'file') {
        const dir = path.join(os.homedir(), 'Downloads', 'Jarvis');
        fs.mkdirSync(dir, { recursive: true });
        let name = safeName(decodeURIComponent(req.headers['x-filename'] || 'arquivo'));
        let dest = path.join(dir, name), i = 1;
        while (fs.existsSync(dest)) { const e = path.extname(name); dest = path.join(dir, `${path.basename(name, e)} (${i++})${e}`); }
        await new Promise((resolve, reject) => { const w = fs.createWriteStream(dest); req.pipe(w); w.on('finish', resolve); w.on('error', reject); });
        ctx.onFile(dest);
        return json(200, { ok: true, name: path.basename(dest) });
      }
      const b = await body();
      switch (action) {
        case 'hello': ctx.onHello(String(b.name || 'Celular').slice(0, 60)); return json(200, { ok: true });
        case 'media': ctx.onMedia(String(b.cmd)); return json(200, { ok: true });
        case 'call': ctx.onCall(String(b.cmd)); return json(200, { ok: true });
        case 'text': ctx.onText(String(b.text || '').slice(0, 20000)); return json(200, { ok: true });
        case 'command': return json(200, { ok: true, reply: await ctx.onCommand(String(b.text || '').slice(0, 500)) });
        case 'lock': ctx.onLock(); return json(200, { ok: true });
        case 'phonelink': ctx.onPhoneLink(); return json(200, { ok: true });
        case 'ntfytest': return json(200, { ok: await ctx.onNtfyTest() });
        default: return json(404, { ok: false });
      }
    } catch (e) { return json(500, { ok: false, error: e.message }); }
  });
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && port < 47820) { port++; server.listen(port, '0.0.0.0'); }
  });
  server.listen(port, '0.0.0.0');
  return {
    url: () => `http://${lanIp()}:${port}/p/${ctx.token()}`,
    port: () => port,
    close: () => server.close(),
  };
}

// ---------------------------------------------------------------- página do celular
const PAGE = `<!DOCTYPE html>
<html lang="pt-BR"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#000000">
<meta name="apple-mobile-web-app-capable" content="yes">
<title>Jarvis</title>
<style>
:root{--bg:#000;--card:#0e0e10;--line:rgba(255,255,255,.07);--text:#ececf0;--muted:#8a8a94;--blue:#a9c7ff;--green:#b8e0c4;--red:#f4b6b0;--amber:#f3d3a6}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:#000;color:var(--text);font:15px/1.4 -apple-system,"Segoe UI",Roboto,system-ui,sans-serif}
body{padding:calc(18px + env(safe-area-inset-top)) 16px 40px;max-width:560px;margin:0 auto}
header{display:flex;align-items:center;gap:12px;margin:4px 2px 18px}
.orb{width:30px;height:30px;border-radius:50%;background:radial-gradient(circle,#f5f7ff 0 14%,#c9d8ff 36%,#8fa8e8 64%,#1a1f33 100%);box-shadow:0 0 16px rgba(169,199,255,.35)}
h1{font-size:20px;margin:0;font-weight:650;letter-spacing:-.01em}
.sub{color:var(--muted);font-size:13px}
.dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--green);margin-right:6px;vertical-align:1px}
.dot.off{background:var(--red)}
.card{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:16px;margin-bottom:12px}
h2{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 12px;font-weight:600}
.np{display:flex;gap:14px;align-items:center}
.art{width:64px;height:64px;border-radius:12px;background:#1a1a1e center/cover;flex:none}
.np-t{font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-a{color:var(--muted);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.np-app{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:12px;margin-top:3px}
.np-app img{width:14px;height:14px;border-radius:3px}
.ctrls{display:flex;justify-content:center;align-items:center;gap:22px;margin-top:14px}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
.ic{width:46px;height:46px;border-radius:50%;display:grid;place-items:center}
.ic:active{background:rgba(255,255,255,.08)}
.ic.big{width:60px;height:60px;background:#f2f2f5;color:#000}
svg{width:24px;height:24px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.fill svg{fill:currentColor;stroke:none}
.vol{display:flex;justify-content:center;gap:10px;margin-top:8px}
.chip{border:1px solid var(--line);border-radius:999px;padding:8px 14px;font-size:13px;color:#d6d6dc;display:inline-flex;align-items:center;gap:6px}
.chip svg{width:16px;height:16px}
.btn{width:100%;border-radius:14px;padding:13px;background:#17171b;border:1px solid var(--line);font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;margin-top:8px}
.btn.primary{background:var(--blue);color:#0b1220;border:0}
.btn svg{width:18px;height:18px}
textarea,input[type=text]{width:100%;background:#000;border:1px solid var(--line);border-radius:14px;color:var(--text);padding:12px;font:inherit;resize:none;outline:0}
textarea:focus,input:focus{border-color:rgba(169,199,255,.45)}
.row{display:flex;gap:8px}.row>*{flex:1}
.step{display:flex;gap:12px;padding:10px 0;border-top:1px solid var(--line)}
.step:first-of-type{border-top:0}
.num{width:24px;height:24px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;font-size:12px;color:var(--muted);flex:none}
.step p{margin:0 0 4px;font-size:14px}
.step small{color:var(--muted);font-size:12.5px;display:block}
.call{display:flex;justify-content:space-around;margin-top:6px}
.call .ic{background:#17171b}
.call .ic.on{background:#f2f2f5;color:#000}
.call .ic.hang{background:var(--red);color:#2a0f0d}
.timer{font-variant-numeric:tabular-nums;color:var(--green);font-weight:600}
.toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%) translateY(20px);background:#f2f2f5;color:#000;padding:10px 16px;border-radius:999px;font-size:14px;font-weight:600;opacity:0;transition:.25s;pointer-events:none}
.toast.on{opacity:1;transform:translateX(-50%)}
.progress{height:4px;border-radius:2px;background:#1c1c20;margin-top:8px;overflow:hidden;display:none}
.progress div{height:100%;width:0;background:var(--blue)}
[hidden]{display:none!important}
</style></head><body>
<header><div class="orb"></div><div><h1>Jarvis</h1><div class="sub"><span class="dot" id="dot"></span><span id="pc">Conectando…</span></div></div></header>

<section class="card" id="callCard" hidden>
  <h2>Ligação no Teams · <span class="timer" id="callTimer">00:00</span></h2>
  <div class="call">
    <button class="ic" data-call="video" id="cVideo" aria-label="Câmera"></button>
    <button class="ic" data-call="mute" id="cMute" aria-label="Microfone"></button>
    <button class="ic" data-call="share" aria-label="Compartilhar tela"></button>
    <button class="ic hang" data-call="leave" aria-label="Desligar"></button>
  </div>
</section>

<section class="card">
  <h2>Tocando agora</h2>
  <div class="np"><div class="art" id="art"></div>
    <div style="min-width:0"><div class="np-t" id="title">Nada tocando</div><div class="np-a" id="artist">—</div><div class="np-app" id="app"></div></div></div>
  <div class="ctrls">
    <button class="ic fill" data-media="prev" aria-label="Anterior"></button>
    <button class="ic big fill" data-media="toggle" id="play" aria-label="Tocar/pausar"></button>
    <button class="ic fill" data-media="next" aria-label="Próxima"></button>
  </div>
  <div class="vol">
    <button class="chip" data-media="voldown">Volume −</button>
    <button class="chip" data-media="mute">Mudo</button>
    <button class="chip" data-media="volup">Volume +</button>
  </div>
</section>

<section class="card">
  <h2>Falar com o Jarvis</h2>
  <div class="row"><input type="text" id="cmd" placeholder="Ex.: abre o Elo, pausa, clima…" enterkeyhint="send"></div>
  <div class="sub" id="reply" style="margin-top:8px"></div>
</section>

<section class="card">
  <h2>Enviar para o PC</h2>
  <textarea id="text" rows="3" placeholder="Texto ou link — links abrem no PC, textos vão para a área de transferência"></textarea>
  <button class="btn primary" id="sendText"></button>
  <label class="btn" id="fileBtn"><input type="file" id="file" multiple hidden></label>
  <div class="progress" id="prog"><div></div></div>
</section>

<section class="card">
  <h2>Notificações</h2>
  <div class="step"><div class="num">1</div><div>
    <p>Do celular para o PC</p>
    <small>Use o “Vincular ao Windows” (já vem nos Samsung). Toque abaixo: o app abre aqui e o PC mostra o código de pareamento.</small>
    <button class="btn" id="phoneLink"></button></div></div>
  <div class="step"><div class="num">2</div><div>
    <p>Do PC para o celular</p>
    <small>Toque para assinar no app ntfy (grátis). Se ele não estiver instalado, a loja abre primeiro.</small>
    <button class="btn" id="ntfy"></button>
    <button class="btn" id="ntfyTest">Enviar teste</button></div></div>
</section>

<section class="card">
  <h2>Computador</h2>
  <button class="btn" id="lock"></button>
</section>

<div class="toast" id="toast"></div>
<script>
const I = {
  prev:'<svg viewBox="0 0 24 24"><path d="M11.5 6.2v11.6c0 .7-.8 1.1-1.3.7L2.6 12.7c-.5-.4-.5-1.1 0-1.5l7.6-5.8c.5-.4 1.3 0 1.3.8zM21.5 6.2v11.6c0 .7-.8 1.1-1.3.7l-7.6-5.8c-.5-.4-.5-1.1 0-1.5l7.6-5.8c.5-.4 1.3 0 1.3.8z"/></svg>',
  next:'<svg viewBox="0 0 24 24"><path d="M2.5 6.2v11.6c0 .7.8 1.1 1.3.7l7.6-5.8c.5-.4.5-1.1 0-1.5L3.8 5.4c-.5-.4-1.3 0-1.3.8zM12.5 6.2v11.6c0 .7.8 1.1 1.3.7l7.6-5.8c.5-.4.5-1.1 0-1.5l-7.6-5.8c-.5-.4-1.3 0-1.3.8z"/></svg>',
  play:'<svg viewBox="0 0 24 24"><path d="M7 3.8c0-.8.9-1.3 1.6-.9l12 7.4c.7.4.7 1.4 0 1.8l-12 7.4c-.7.4-1.6-.1-1.6-.9z"/></svg>',
  pause:'<svg viewBox="0 0 24 24"><rect x="5.5" y="3.5" width="4.5" height="17" rx="1.3"/><rect x="14" y="3.5" width="4.5" height="17" rx="1.3"/></svg>',
  mic:'<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4"/></svg>',
  micOff:'<svg viewBox="0 0 24 24"><path d="M3 3l18 18M9 9v1a3 3 0 0 0 5 2.2M15 9.3V5a3 3 0 0 0-5.7-1.3M19 10a7 7 0 0 1-1.2 3.9M5 10a7 7 0 0 0 10.8 5.9M12 17v4"/></svg>',
  cam:'<svg viewBox="0 0 24 24"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3"/></svg>',
  camOff:'<svg viewBox="0 0 24 24"><path d="M3 3l18 18M16 16v0a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2M10 6h4a2 2 0 0 1 2 2v2l6-3v10"/></svg>',
  share:'<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 14V8M9 10.5L12 7.5l3 3M8 21h8"/></svg>',
  hang:'<svg viewBox="0 0 24 24"><path d="M3 14.5c5-4.7 13-4.7 18 0l-2.3 2.6-3.5-1.6.2-2.6a11 11 0 0 0-6.8 0l.2 2.6-3.5 1.6z"/></svg>',
  send:'<svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 17-3-7z"/></svg>',
  clip:'<svg viewBox="0 0 24 24"><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg>',
  link:'<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
  bell:'<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  lock:'<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
};
const $ = (s) => document.querySelector(s);
const base = location.pathname.replace(/^\\/p\\//, '/api/').replace(/\\/$/, '');
const api = (a, data) => fetch(base + '/' + a, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data || {}) }).then((r) => r.json());
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2200); };
const isAndroid = /android/i.test(navigator.userAgent), isIOS = /iphone|ipad/i.test(navigator.userAgent);

document.querySelectorAll('[data-media]').forEach((b) => { if (I[b.dataset.media]) b.innerHTML = I[b.dataset.media]; b.onclick = () => api('media', { cmd: b.dataset.media }); });
$('#play').innerHTML = I.play;
$('[data-call="share"]').innerHTML = I.share; $('[data-call="leave"]').innerHTML = I.hang;
document.querySelectorAll('[data-call]').forEach((b) => b.onclick = () => api('call', { cmd: b.dataset.call }));
$('#sendText').innerHTML = I.send + 'Enviar';
$('#fileBtn').insertAdjacentHTML('afterbegin', I.clip + 'Foto ou arquivo');
$('#phoneLink').innerHTML = I.link + 'Parear com o Vincular ao Windows';
$('#ntfy').innerHTML = I.bell + 'Assinar avisos do PC';
$('#lock').innerHTML = I.lock + 'Bloquear o PC';

let artId = '', st = {};
async function poll() {
  try {
    st = await (await fetch(base + '/state', { cache: 'no-store' })).json();
    $('#dot').className = 'dot'; $('#pc').textContent = 'Conectado a ' + st.pc;
    const m = st.media || {};
    $('#title').textContent = m.title || 'Nada tocando';
    $('#artist').textContent = m.artist || '—';
    $('#app').innerHTML = m.appName ? (m.appIcon ? '<img src="' + m.appIcon + '" alt="">' : '') + m.appName : '';
    $('#play').innerHTML = m.status === 'Playing' ? I.pause : I.play;
    if (m.artId !== artId) { artId = m.artId; $('#art').style.backgroundImage = m.artId ? 'url(' + base + '/art?v=' + m.artId + ')' : ''; }
    const c = st.call || {};
    $('#callCard').hidden = !c.inCall;
    if (c.inCall) {
      $('#cMute').innerHTML = c.muted ? I.micOff : I.mic; $('#cMute').classList.toggle('on', c.muted === false);
      $('#cVideo').innerHTML = c.video ? I.cam : I.camOff; $('#cVideo').classList.toggle('on', !!c.video);
      const s = Math.floor((Date.now() - c.since) / 1000);
      $('#callTimer').textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n, i) => i === 0 && !n ? null : String(n).padStart(2, '0')).filter(Boolean).join(':');
    }
  } catch { $('#dot').className = 'dot off'; $('#pc').textContent = 'Sem conexão com o PC — mesmo Wi-Fi?'; }
}
poll(); setInterval(poll, 1500);

$('#sendText').onclick = async () => {
  const t = $('#text').value.trim(); if (!t) return;
  await api('text', { text: t }); $('#text').value = '';
  toast(/^https?:\\/\\//i.test(t) ? 'Abrindo no PC' : 'Copiado no PC');
};
$('#file').onchange = async (e) => {
  const files = [...e.target.files]; if (!files.length) return;
  const prog = $('#prog'), bar = prog.firstElementChild; prog.style.display = 'block';
  for (const [i, f] of files.entries()) {
    await new Promise((resolve) => {
      const x = new XMLHttpRequest();
      x.open('POST', base + '/file');
      x.setRequestHeader('x-filename', encodeURIComponent(f.name));
      x.upload.onprogress = (ev) => { bar.style.width = ((i + ev.loaded / ev.total) / files.length * 100) + '%'; };
      x.onloadend = resolve; x.send(f);
    });
  }
  prog.style.display = 'none'; bar.style.width = '0'; e.target.value = '';
  toast(files.length > 1 ? files.length + ' arquivos enviados' : 'Arquivo enviado');
};
$('#cmd').onkeydown = async (e) => {
  if (e.key !== 'Enter') return;
  const t = e.target.value.trim(); if (!t) return;
  e.target.value = ''; $('#reply').textContent = '…';
  const r = await api('command', { text: t });
  $('#reply').textContent = r.reply || 'Feito.';
};
$('#phoneLink').onclick = () => {
  api('phonelink');
  if (isAndroid) location.href = 'intent://#Intent;package=com.microsoft.appmanager;S.browser_fallback_url=' + encodeURIComponent('https://play.google.com/store/apps/details?id=com.microsoft.appmanager') + ';end';
  else if (isIOS) location.href = 'https://apps.apple.com/app/id1453707427';
  else toast('Abra no celular');
};
$('#ntfy').onclick = () => {
  if (!st.ntfy) return;
  const u = new URL(st.ntfy.server);
  const store = isIOS ? 'https://apps.apple.com/app/ntfy/id1625396347' : 'https://play.google.com/store/apps/details?id=io.heckel.ntfy';
  if (isAndroid) location.href = 'intent://' + u.host + '/' + st.ntfy.topic + '#Intent;scheme=ntfy;package=io.heckel.ntfy;S.browser_fallback_url=' + encodeURIComponent(store) + ';end';
  else location.href = 'ntfy://' + u.host + '/' + st.ntfy.topic;
};
$('#ntfyTest').onclick = async () => { const r = await api('ntfytest'); toast(r.ok ? 'Teste enviado' : 'Falhou'); };
$('#lock').onclick = async () => { await api('lock'); toast('PC bloqueado'); };

const model = (navigator.userAgent.match(/;\\s*([^;)]+?)\\s+Build\\//) || [])[1] || (isIOS ? 'iPhone' : 'Celular');
api('hello', { name: model });
</script></body></html>`;

module.exports = { start, lanIp };
