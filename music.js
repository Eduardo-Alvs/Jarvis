// Busca de músicas: YouTube Music (sem conta) e Spotify (conta própria via OAuth PKCE).
const http = require('http');
const crypto = require('crypto');
const { shell, app } = require('electron');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SP_PORT = 47802;
const SP_REDIRECT = `http://127.0.0.1:${SP_PORT}/callback`;
const SP_SCOPES = 'user-read-playback-state user-modify-playback-state';

let store; // { getKey, setKey, cfg, save }
function init(s) { store = s; }

// ---------------------------------------------------------------- YouTube Music
const YTM_SONGS = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D'; // filtro "Músicas"
function bigThumb(url) { return (url || '').replace(/=w\d+-h\d+[^&]*$/, '=w120-h120-l90-rj').replace(/\/(default|mqdefault)\.jpg/, '/hqdefault.jpg'); }
async function ytmSearch(q) {
  const r = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://music.youtube.com', 'user-agent': UA },
    body: JSON.stringify({ query: q, params: YTM_SONGS, context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241211.01.00', hl: 'pt', gl: 'BR' } } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('YouTube Music respondeu ' + r.status);
  const j = await r.json();
  const out = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object' || out.length >= 12) return;
    const it = o.musicResponsiveListItemRenderer;
    if (it) {
      const cols = (it.flexColumns || []).map((c) => (c.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((x) => x.text).join(''));
      const id = it.playlistItemData?.videoId
        || it.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
      if (!id) return;
      const parts = (cols[1] || '').split(' • ');
      const dur = /^\d+:\d{2}(:\d{2})?$/.test(parts[parts.length - 1] || '') ? parts.pop() : '';
      const th = it.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
      out.push({ id, source: 'ytmusic', title: cols[0] || '', artist: parts[0] || '', album: parts[1] || '', dur, thumb: bigThumb(th[th.length - 1]?.url) });
      return;
    }
    for (const k in o) walk(o[k]);
  };
  walk(j);
  return out;
}
function ytmPlay(id) { shell.openExternal('https://music.youtube.com/watch?v=' + encodeURIComponent(id)); return { via: 'browser' }; }

// ---------------------------------------------------------------- Spotify
let spAccess = '', spAccessExp = 0, authServer = null;
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const spClientId = () => (store.cfg().music?.spotifyClientId || '').trim();
const spConnected = () => !!(spClientId() && store.getKey('spotify_refresh'));

async function spToken(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: spClientId(), ...params }), signal: AbortSignal.timeout(10000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error || 'Spotify recusou o login (' + r.status + ')');
  spAccess = j.access_token; spAccessExp = Date.now() + (j.expires_in - 60) * 1000;
  if (j.refresh_token) { store.setKey('spotify_refresh', j.refresh_token); store.save(); }
  return spAccess;
}
async function spAccessToken() {
  if (spAccess && Date.now() < spAccessExp) return spAccess;
  const rt = store.getKey('spotify_refresh');
  if (!rt || !spClientId()) throw new Error('Spotify não conectado');
  try { return await spToken({ grant_type: 'refresh_token', refresh_token: rt }); }
  catch (e) { store.setKey('spotify_refresh', ''); store.save(); throw new Error('Login do Spotify expirou. Conecte de novo.'); }
}
async function spApi(method, pathq, body) {
  const t = await spAccessToken();
  const r = await fetch('https://api.spotify.com/v1' + pathq, {
    method, headers: { authorization: 'Bearer ' + t, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000),
  });
  const txt = await r.text();
  let j = {}; try { j = txt ? JSON.parse(txt) : {}; } catch { /* vazio */ }
  return { status: r.status, ok: r.ok, data: j };
}

function spConnect(clientId) {
  clientId = (clientId || '').trim();
  if (!/^[a-f0-9]{32}$/i.test(clientId)) return Promise.reject(new Error('Client ID inválido: são 32 letras e números, copiados do painel do Spotify.'));
  const c = store.cfg(); c.music = { ...(c.music || {}), spotifyClientId: clientId }; store.save();
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(12));
  return new Promise((resolve, reject) => {
    try { authServer?.close(); } catch { /* ok */ }
    const page = (msg) => `<!doctype html><meta charset="utf-8"><body style="background:#000;color:#ededf0;font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0"><p>${msg}</p>`;
    const timer = setTimeout(() => { try { authServer.close(); } catch { /* ok */ } reject(new Error('Tempo esgotado esperando o login do Spotify.')); }, 5 * 60000);
    authServer = http.createServer(async (req, res) => {
      const u = new URL(req.url, SP_REDIRECT);
      if (u.pathname !== '/callback') { res.writeHead(404); return res.end(); }
      const done = (ok, msg) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page(msg)); clearTimeout(timer); setTimeout(() => authServer.close(), 500); };
      if (u.searchParams.get('state') !== state) return done(false, 'Pedido inválido.');
      if (u.searchParams.get('error')) { done(false, 'Login cancelado. Pode fechar esta aba.'); return reject(new Error('Login cancelado no Spotify.')); }
      try {
        await spToken({ grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: SP_REDIRECT, code_verifier: verifier });
        done(true, 'Spotify conectado ao Jarvis. Pode fechar esta aba.'); resolve(true);
      } catch (e) { done(false, 'Não deu certo: ' + e.message); reject(e); }
    });
    authServer.on('error', (e) => { clearTimeout(timer); reject(new Error('Porta ' + SP_PORT + ' ocupada: ' + e.message)); });
    authServer.listen(SP_PORT, '127.0.0.1', () => {
      shell.openExternal('https://accounts.spotify.com/authorize?' + new URLSearchParams({
        client_id: clientId, response_type: 'code', redirect_uri: SP_REDIRECT, scope: SP_SCOPES,
        code_challenge_method: 'S256', code_challenge: challenge, state,
      }));
    });
  });
}
function spDisconnect() { spAccess = ''; spAccessExp = 0; store.setKey('spotify_refresh', ''); store.save(); }

async function spSearch(q) {
  const r = await spApi('GET', '/search?' + new URLSearchParams({ q, type: 'track', limit: '12', market: 'from_token' }));
  if (!r.ok) throw new Error(r.data?.error?.message || 'Spotify respondeu ' + r.status);
  return (r.data.tracks?.items || []).map((t) => {
    const s = Math.round(t.duration_ms / 1000);
    const imgs = t.album?.images || [];
    return {
      id: t.id, uri: t.uri, source: 'spotify', title: t.name, artist: (t.artists || []).map((a) => a.name).join(', '),
      album: t.album?.name || '', dur: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
      thumb: (imgs[imgs.length - 2] || imgs[imgs.length - 1] || imgs[0])?.url || '',
    };
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function openSpotifyTrack(id) {
  const hasApp = !!app.getApplicationNameForProtocol('spotify://');
  shell.openExternal(hasApp ? 'spotify:track:' + id : 'https://open.spotify.com/track/' + id);
  return hasApp;
}
async function spPlay(id) {
  const uri = 'spotify:track:' + id;
  // Premium: toca direto num aparelho ativo; sem aparelho, abre o app e tenta de novo.
  let r = await spApi('PUT', '/me/player/play', { uris: [uri] });
  if (r.status === 204 || r.ok) return { via: 'spotify' };
  if (r.status === 404) {
    openSpotifyTrack(id);
    for (let i = 0; i < 8; i++) {
      await sleep(1000);
      const d = await spApi('GET', '/me/player/devices');
      const dev = (d.data.devices || []).find((x) => !x.is_restricted);
      if (dev) {
        r = await spApi('PUT', '/me/player/play?device_id=' + dev.id, { uris: [uri] });
        if (r.status === 204 || r.ok) return { via: 'spotify' };
        break;
      }
    }
    return { via: 'open' };
  }
  // 403 = conta gratuita: o Spotify não deixa apps controlarem; abre a música no app.
  openSpotifyTrack(id);
  return { via: 'open', free: r.status === 403 };
}

module.exports = {
  init, SP_REDIRECT,
  search: (q, source) => (source === 'spotify' ? spSearch(q) : ytmSearch(q)),
  play: (item) => (item.source === 'spotify' ? spPlay(item.id) : ytmPlay(item.id)),
  spotifyStatus: () => ({ connected: spConnected(), clientId: spClientId(), redirect: SP_REDIRECT }),
  spotifyConnect: spConnect, spotifyDisconnect: spDisconnect,
};
