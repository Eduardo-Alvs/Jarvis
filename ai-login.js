// "Entrar" nos bots grátis: OpenRouter por OAuth (automático); Groq, Gemini e outros
// abrem a página de chaves e o Jarvis pega a chave sozinho quando ela é copiada.
const http = require('http');
const crypto = require('crypto');
const { shell, clipboard } = require('electron');

const OR_PORT = 47803;
const OR_CALLBACK = `http://localhost:${OR_PORT}/openrouter`;
const KEY_RX = {
  openrouter: /\bsk-or-v1-[a-f0-9]{64}\b/,
  groq: /\bgsk_[A-Za-z0-9]{40,}\b/,
  gemini: /\bAIza[0-9A-Za-z_-]{35}\b/,
  xai: /\bxai-[A-Za-z0-9]{40,}\b/,
  openai: /\bsk-(?:proj-)?[A-Za-z0-9_-]{30,}\b/,
};
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let cancelCurrent = null;

function cancel() { if (cancelCurrent) { cancelCurrent(); cancelCurrent = null; } }

function page(msg) {
  return `<!doctype html><meta charset="utf-8"><title>Jarvis</title><body style="background:#000;color:#ededf0;font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0"><p>${msg}</p>`;
}

/** OpenRouter: login com Google/GitHub/e-mail, devolve uma chave pronta (PKCE). */
function openrouter() {
  cancel();
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  return new Promise((resolve, reject) => {
    const servers = [];
    let finished = false;
    const end = () => { finished = true; clearTimeout(timer); setTimeout(() => servers.forEach((s) => { try { s.close(); } catch { /* ok */ } }), 500); };
    const timer = setTimeout(() => { end(); reject(new Error('Tempo esgotado esperando o login.')); }, 5 * 60000);
    cancelCurrent = () => { if (!finished) { end(); reject(new Error('cancelado')); } };
    const handler = async (req, res) => {
      const u = new URL(req.url, OR_CALLBACK);
      if (u.pathname !== '/openrouter' || finished) { res.writeHead(404); return res.end(); }
      const reply = (msg) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page(msg)); };
      const code = u.searchParams.get('code');
      if (!code) { reply('Login cancelado. Pode fechar esta aba.'); end(); return reject(new Error('Login cancelado.')); }
      try {
        const r = await fetch('https://openrouter.ai/api/v1/auth/keys', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }), signal: AbortSignal.timeout(15000),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.key) throw new Error(j.error?.message || 'OpenRouter recusou (' + r.status + ')');
        reply('Pronto! O Jarvis já está conectado. Pode fechar esta aba.'); end(); resolve(j.key);
      } catch (e) { reply('Não deu certo: ' + e.message); end(); reject(e); }
    };
    // só na própria máquina (IPv4 e IPv6), sem abrir porta para a rede
    let ready = 0, failed = 0;
    for (const host of ['127.0.0.1', '::1']) {
      const s = http.createServer(handler);
      servers.push(s);
      s.on('error', () => { if (++failed === 2) { end(); reject(new Error('Porta ' + OR_PORT + ' ocupada.')); } else if (ready + failed === 2) go(); });
      s.listen(OR_PORT, host, () => { if (++ready + failed === 2) go(); });
    }
    function go() {
      shell.openExternal('https://openrouter.ai/auth?' + new URLSearchParams({ callback_url: OR_CALLBACK, code_challenge: challenge, code_challenge_method: 'S256' }));
    }
  });
}

/** Abre a página de chaves e espera a chave aparecer na área de transferência. */
function watchClipboard(provider, url) {
  cancel();
  const rx = KEY_RX[provider];
  if (!rx) return Promise.reject(new Error('Provedor sem login automático.'));
  const before = clipboard.readText();
  if (url) shell.openExternal(url);
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      const txt = clipboard.readText();
      const m = txt !== before && txt.match(rx);
      if (m) { stop(); resolve(m[0]); } else if (Date.now() - t0 > 10 * 60000) { stop(); reject(new Error('Tempo esgotado. Cole a chave manualmente.')); }
    }, 700);
    const stop = () => { clearInterval(iv); cancelCurrent = null; };
    cancelCurrent = () => { stop(); reject(new Error('cancelado')); };
  });
}

module.exports = { openrouter, watchClipboard, cancel, KEY_RX };
