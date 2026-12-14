// Jarvis — ilha dinâmica para Windows e Linux
const {
  app, BrowserWindow, ipcMain, screen, shell, globalShortcut, Tray, Menu,
  nativeImage, safeStorage, session, net, dialog, clipboard, desktopCapturer, webContents,
} = require('electron');
const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const readline = require('readline');
const { spawn, execFile } = require('child_process');
const QRCode = require('qrcode');
const phone = require('./phone');
const IS_WIN = process.platform === 'win32';
const lx = IS_WIN ? null : require('./linux');
// Linux: janela transparente precisa disso em alguns ambientes
if (!IS_WIN) app.commandLine.appendSwitch('enable-transparent-visuals');

// Sites como WhatsApp Web recusam o user agent padrão do Electron.
app.userAgentFallback = app.userAgentFallback
  .replace(/\s*Electron\/\S+/i, '')
  .replace(/\s*jarvis\/\S+/i, '');
const UA = app.userAgentFallback;
// Usa a pilha de rede do Chromium: passa como navegador normal (o fetch do Node
// é bloqueado pelo DuckDuckGo) e respeita proxy do sistema.
const fetch = (url, opts) => net.fetch(url, opts);

// Modo de teste: perfil separado (não briga com o Jarvis aberto) e sem tela compartilhada
if (process.env.JARVIS_DEBUG) app.setPath('userData', path.join(app.getPath('temp'), 'jarvis-debug'));
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// ---------------------------------------------------------------- config
const PROVIDERS = {
  free:       { name: 'Jarvis grátis (sem conta)', baseUrl: 'https://text.pollinations.ai/openai', model: 'openai', keyUrl: '', noKey: true },
  groq:       { name: 'Groq (grátis)',        baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyUrl: 'https://console.groq.com/keys' },
  gemini:     { name: 'Google Gemini (grátis)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', keyUrl: 'https://aistudio.google.com/apikey' },
  openrouter: { name: 'OpenRouter (Muse, GLM, Gemma grátis)', baseUrl: 'https://openrouter.ai/api/v1', model: 'meta/muse-ember-1.1:free', keyUrl: 'https://openrouter.ai/keys' },
  xai:        { name: 'Grok (xAI)',           baseUrl: 'https://api.x.ai/v1', model: 'grok-3-mini', keyUrl: 'https://console.x.ai' },
  ollama:     { name: 'Ollama (local, sem chave)', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', keyUrl: 'https://ollama.com/download', noKey: true },
  openai:     { name: 'OpenAI',               baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', keyUrl: 'https://platform.openai.com/api-keys' },
  custom:     { name: 'Outro (compatível OpenAI)', baseUrl: '', model: '', keyUrl: '', noKey: true },
};
const STT = {
  groq:   { baseUrl: 'https://api.groq.com/openai/v1', model: 'whisper-large-v3-turbo' },
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'whisper-1' },
};

const CONFIG_PATH = path.join(app.getPath('userData'), 'config.json');
const DEFAULTS = {
  ai: { provider: 'free', baseUrl: PROVIDERS.free.baseUrl, model: PROVIDERS.free.model },
  keys: {},                       // provider -> chave criptografada (DPAPI)
  voice: { stt: 'groq', speak: true, wakeWord: false, lang: 'pt' },
  weather: { city: '' },
  ntfy: { server: 'https://ntfy.sh', topic: '', dnd: false },
  ui: { hoverExpand: true, pos: 0.5, mini: false, miniPos: { x: 0.985, y: 0.06 } },
  chats: { background: true },
  notif: { windows: true },
  phone: { token: '', lastDevice: '', fw: false },
  autostart: false,
  apps: [],
  music: { source: 'ytmusic', spotifyClientId: '' },
};
let cfg;

function merge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object'
      ? merge(base[k], v) : v;
  }
  return out;
}
function loadConfig() {
  try { cfg = merge(DEFAULTS, JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))); }
  catch { cfg = merge(DEFAULTS, {}); }
  if (!cfg.ntfy.topic) { cfg.ntfy.topic = 'jarvis-' + crypto.randomBytes(6).toString('hex'); saveConfigFile(); }
  // sem chave no provedor escolhido: começa no bot grátis, que funciona na hora
  if (!PROVIDERS[cfg.ai.provider]?.noKey && !cfg.keys[cfg.ai.provider]) { useProvider('free'); saveConfigFile(); }
  if (cfg.ai.provider === 'openrouter' && /llama-3\.3-70b-instruct:free/.test(cfg.ai.model)) { cfg.ai.model = PROVIDERS.openrouter.model; saveConfigFile(); }
  if (!/^[a-f0-9]{32}$/.test(cfg.phone.token)) { cfg.phone.token = crypto.randomBytes(16).toString('hex'); saveConfigFile(); }
}
function useProvider(p) {
  const d = PROVIDERS[p]; if (!d) return;
  cfg.ai = { ...cfg.ai, provider: p, baseUrl: d.baseUrl || cfg.ai.baseUrl, model: d.model || cfg.ai.model };
}
function saveConfigFile() {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}
function getKey(provider) {
  const enc = cfg.keys[provider];
  if (!enc) return '';
  if (enc.startsWith('plain:')) return Buffer.from(enc.slice(6), 'base64').toString('utf8');
  try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { return ''; }
}
function setKey(provider, key) {
  if (!key) { delete cfg.keys[provider]; return; }
  // Linux sem chaveiro (gnome-keyring/kwallet): guarda só no arquivo do usuário, sem criptografia
  cfg.keys[provider] = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(key).toString('base64') : 'plain:' + Buffer.from(key).toString('base64');
}
function publicConfig() {
  const { keys, ...rest } = cfg;
  const hasKey = Object.fromEntries(Object.keys(PROVIDERS).map((p) => [p, !!keys[p]]));
  return { ...rest, hasKey, providers: PROVIDERS, userName: os.userInfo().username, platform: process.platform };
}

// ---------------------------------------------------------------- windows
let island, chatWin, tray, quitting = false;
const PAD = 14, TOP = 6;

function createIsland() {
  island = new BrowserWindow({
    width: 260, height: 70, frame: false, transparent: true, resizable: true,
    thickFrame: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
    show: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, webviewTag: true, backgroundThrottling: false },
  });
  // 'screen-saver' é o nível mais alto: fica acima de tudo, inclusive da barra de tarefas
  // e de janelas em tela cheia. O Windows às vezes rebaixa janelas, então reafirmamos.
  island.setAlwaysOnTop(true, 'screen-saver');
  island.setVisibleOnAllWorkspaces(true);
  setInterval(() => {
    if (island.isDestroyed() || !island.isVisible()) return;
    island.setAlwaysOnTop(true, 'screen-saver');
    if (!loginWins.size) island.moveTop(); // janela de login do Social aberta: deixa ela por cima
    keepPlaced();
  }, 2500);
  screen.on('display-metrics-changed', () => keepPlaced(true));
  screen.on('display-removed', () => keepPlaced(true));
  island.loadFile(path.join(__dirname, 'src', 'index.html'));
  island.once('ready-to-show', () => { resizeIsland(220, 38); island.showInactive(); });
  // Foco indo para o WhatsApp/Teams de dentro da ilha também dispara "blur" na janela:
  // só avisa a ilha quando o foco saiu de verdade para outro programa.
  island.on('blur', () => setTimeout(() => {
    if (!island || island.isDestroyed() || island.isFocused()) return;
    const fw = webContents.getFocusedWebContents();
    if (fw && !fw.isDestroyed() && (fw === island.webContents || fw.hostWebContents === island.webContents)) return;
    island.webContents.send('island:blur');
  }, 80));
  if (process.env.JARVIS_DEBUG) {
    island.webContents.on('console-message', (e) => console.log('[ilha]', e.level, e.message, e.lineNumber || ''));
    island.webContents.on('did-finish-load', () => {
      if (process.env.JARVIS_DEBUG === 'open') setTimeout(() => island.webContents.send('island:toggle', 'open'), 1500);
      if (process.env.JARVIS_TAB) setTimeout(() => island.webContents.executeJavaScript(`showTab(${JSON.stringify(process.env.JARVIS_TAB)})`), 1700);
      if (process.env.JARVIS_EVAL) setTimeout(() => island.webContents.executeJavaScript(process.env.JARVIS_EVAL).catch((e) => console.log('eval', e)), 2500);
      // captura só a janela do Jarvis (nada do resto da tela) e fecha
      if (process.env.JARVIS_SHOT) setTimeout(async () => {
        fs.writeFileSync(process.env.JARVIS_SHOT, (await island.webContents.capturePage()).toPNG());
        quitting = true; app.quit();
      }, +(process.env.JARVIS_WAIT || 9000));
    });
  }
  island.on('close', (e) => { if (!quitting) e.preventDefault(); });
}

// A ilha pode ser arrastada para os lados; a posição é guardada como fração da largura da tela.
let islandSize = [0, 0], dragT = null;
function islandX(W, pos = cfg.ui.pos ?? 0.5) {
  const wa = screen.getPrimaryDisplay().workArea;
  const x = wa.x + Math.round(wa.width * pos - W / 2);
  return Math.min(Math.max(x, wa.x), wa.x + wa.width - W);
}
let miniSized = false;
/** Bolinha: posição livre (centro guardado em fração da área útil), sempre dentro da tela. */
function miniBounds(W, H) {
  const wa = screen.getPrimaryDisplay().workArea, p = cfg.ui.miniPos || { x: 0.985, y: 0.06 };
  const cx = wa.x + wa.width * p.x, cy = wa.y + wa.height * p.y;
  return {
    x: Math.round(Math.min(Math.max(cx - W / 2, wa.x), wa.x + wa.width - W)),
    y: Math.round(Math.min(Math.max(cy - (TOP + (H - TOP - PAD) / 2), wa.y), wa.y + wa.height - H)),
    width: W, height: H,
  };
}
function resizeIsland(w, h, mode) {
  const wa = screen.getPrimaryDisplay().workArea;
  const W = Math.round(w + PAD * 2), H = Math.round(h + TOP + PAD);
  islandSize = [W, H];
  miniSized = mode === 'mini';
  island.setBounds(miniSized ? miniBounds(W, H) : { x: islandX(W), y: wa.y, width: W, height: H });
  repaint(); // crescendo ou encolhendo: sem redesenho o Windows mostra o quadro antigo cortado
}
/** Janela transparente no Windows às vezes cresce mas continua desenhando no tamanho antigo
 *  (o painel aparece cortado). Um "empurrãozinho" no tamanho força o redesenho. */
let repaintT = null;
function repaint() {
  if (!IS_WIN) return;
  clearTimeout(repaintT);
  repaintT = setTimeout(() => {
    if (!island || island.isDestroyed() || dragT) return;
    const b = island.getBounds();
    island.setBounds({ ...b, height: b.height + 1 });
    island.setBounds(b);
    island.webContents.invalidate();
  }, 80);
  // segunda passada: a animação de encolher termina ~0,5 s depois
  setTimeout(() => { if (island && !island.isDestroyed() && !dragT) island.webContents.invalidate(); }, 650);
}
/** Se o Windows empurrar a ilha (ex.: ao voltar do navegador), devolve para o lugar. */
function keepPlaced(force) {
  if (!island || island.isDestroyed() || dragT || !islandSize[0]) return;
  const [W, H] = islandSize, b = island.getBounds(), wa = screen.getPrimaryDisplay().workArea;
  const want = miniSized ? miniBounds(W, H) : { x: islandX(W), y: wa.y, width: W, height: H };
  // tolerância de 2 px: com escala de tela (125%, 150%) o Windows arredonda e não queremos redimensionar à toa
  const off = (a, c) => Math.abs(a - c) > 2;
  if (force || off(b.width, W) || off(b.height, H)) { island.setBounds(want); repaint(); }
  else if (off(b.x, want.x) || off(b.y, want.y)) island.setPosition(want.x, want.y);
}
ipcMain.on('island:drag', (_e, phase) => {
  const wa = screen.getPrimaryDisplay().workArea;
  if (miniSized) {
    // bolinha: arrasta livre e gruda na borda lateral mais próxima
    if (phase === 'start') {
      const c = screen.getCursorScreenPoint(), b = island.getBounds(), gx = c.x - b.x, gy = c.y - b.y;
      clearInterval(dragT);
      dragT = setInterval(() => {
        const p = screen.getCursorScreenPoint(), [W, H] = islandSize;
        island.setBounds({
          x: Math.min(Math.max(p.x - gx, wa.x), wa.x + wa.width - W),
          y: Math.min(Math.max(p.y - gy, wa.y), wa.y + wa.height - H), width: W, height: H,
        });
      }, 16);
    } else if (phase === 'end') {
      clearInterval(dragT); dragT = null;
      const b = island.getBounds();
      const cx = (b.x + b.width / 2 - wa.x) / wa.width;
      const cy = (b.y + TOP + (b.height - TOP - PAD) / 2 - wa.y) / wa.height;
      cfg.ui.miniPos = { x: cx < 0.5 ? 0.015 : 0.985, y: Math.round(Math.min(Math.max(cy, 0.03), 0.97) * 1000) / 1000 };
      saveConfigFile();
      const [W, H] = islandSize;
      island.setBounds(miniBounds(W, H));
    }
    return;
  }
  if (phase === 'start') {
    const grab = screen.getCursorScreenPoint().x - island.getBounds().x;
    clearInterval(dragT);
    dragT = setInterval(() => {
      const [W, H] = islandSize;
      const x = Math.min(Math.max(screen.getCursorScreenPoint().x - grab, wa.x), wa.x + wa.width - W);
      island.setBounds({ x, y: wa.y, width: W, height: H });
    }, 16);
  } else if (phase === 'end') {
    clearInterval(dragT); dragT = null;
    const b = island.getBounds();
    let pos = (b.x + b.width / 2 - wa.x) / wa.width;
    if (Math.abs(pos - 0.5) < 0.03) pos = 0.5; // gruda no centro
    cfg.ui.pos = Math.round(pos * 1000) / 1000;
    saveConfigFile();
    resizeIsland(islandSize[0] - PAD * 2, islandSize[1] - TOP - PAD);
  } else if (phase === 'center') {
    cfg.ui.pos = 0.5; saveConfigFile();
    resizeIsland(islandSize[0] - PAD * 2, islandSize[1] - TOP - PAD);
  }
});

// WhatsApp e Teams agora vivem dentro da ilha (aba Chats)
function openChat(service, extra = {}) {
  island.webContents.send('chat:open', { service, ...extra });
  island.focus();
}

function toggleExpand(mode) {
  island.webContents.send('island:toggle', mode);
  island.focus();
}

function trayIcon() {
  const s = 16, buf = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5), i = (y * s + x) * 4;
    const on = d < 7.5, ring = d > 5.2;
    buf[i] = on ? (ring ? 255 : 40) : 0;     // B
    buf[i + 1] = on ? (ring ? 210 : 40) : 0; // G
    buf[i + 2] = on ? (ring ? 80 : 40) : 0;  // R
    buf[i + 3] = on ? 255 : 0;
  }
  return nativeImage.createFromBitmap(buf, { width: s, height: s });
}
function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'));
  tray = new Tray(img.isEmpty() ? trayIcon() : img.resize({ width: 16, height: 16, quality: 'best' }));
  tray.setToolTip('Jarvis');
  buildTrayMenu();
  tray.on('click', () => toggleExpand('open'));
}
function buildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir Jarvis  (Ctrl+Alt+J)', click: () => toggleExpand('open') },
    { label: cfg.ui.mini ? 'Voltar para a barra' : 'Minimizar para bolinha', click: () => island.webContents.send('island:mini', !cfg.ui.mini) },
    { label: 'Ouvir comando  (Ctrl+Alt+Espaço)', click: () => island.webContents.send('voice:ptt') },
    { label: 'WhatsApp', click: () => openChat('whatsapp') },
    { type: 'separator' },
    { label: 'Recarregar', click: () => island.reload() },
    { label: 'Sair', click: () => { quitting = true; app.quit(); } },
  ]));
}

// ---------------------------------------------------------------- media (Windows SMTC)
let mediaProc;
let lastMedia = { none: true }, lastArt = null;
const appIcons = {};
function appLabel(id = '') {
  if (/spotify/i.test(id)) return 'Spotify';
  if (/chrome/i.test(id)) return 'Google Chrome';
  if (/msedge|edge/i.test(id)) return 'Microsoft Edge';
  if (/firefox/i.test(id)) return 'Firefox';
  if (/opera/i.test(id)) return 'Opera';
  if (/brave/i.test(id)) return 'Brave';
  if (/whatsapp/i.test(id)) return 'WhatsApp';
  return id.split(/[!\\]/).filter(Boolean).pop()?.replace(/\.exe$/i, '') || '';
}
function startMedia() {
  if (!IS_WIN) { const h = lx.startMedia(onMediaMsg); mediaProc = { stdin: { write: (c) => h.send(c.trim()) }, kill: () => h.kill() }; return; }
  const script = path.join(__dirname, 'media.ps1').replace('app.asar', 'app.asar.unpacked');
  mediaProc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true });
  readline.createInterface({ input: mediaProc.stdout }).on('line', (line) => {
    let m;
    try { m = JSON.parse(line); } catch { return; }
    onMediaMsg(m);
  });
  mediaProc.on('exit', () => { mediaProc = null; if (!quitting) setTimeout(startMedia, 4000); });
}
function onMediaMsg(m) {
  {
    if (m.trackChanged) {
      lastArt = m.art || null;
      m.artId = m.art ? crypto.createHash('md5').update(m.art).digest('hex').slice(0, 10) : '';
    } else m.artId = lastMedia.artId;
    if (m.app && m.appPath && !(m.app in appIcons)) {
      appIcons[m.app] = null;
      getIcons([m.appPath], 64).then((r) => { appIcons[m.app] = r[m.appPath] || null; }).catch(() => {});
    }
    if (m.app) { m.appIcon = appIcons[m.app] || null; m.appName = appLabel(m.app); }
    lastMedia = { ...m, art: undefined };
    island?.webContents.send('media', m);
  }
}
ipcMain.on('media:cmd', (_e, cmd) => {
  if (['toggle', 'play', 'pause', 'next', 'prev', 'volup', 'voldown', 'mute'].includes(cmd)) mediaProc?.stdin.write(cmd + '\n');
});

// ---------------------------------------------------------------- bluetooth
function runBt(...args) {
  if (!IS_WIN) return lx.bt(...args);
  const script = path.join(__dirname, 'bt.ps1').replace('app.asar', 'app.asar.unpacked');
  return new Promise((resolve, reject) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], { windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('error', reject);
    p.on('exit', () => {
      try { resolve(JSON.parse(out.trim().split(/\r?\n/).pop())); } catch { reject(new Error('Bluetooth indisponível')); }
    });
  });
}
ipcMain.handle('bt:list', () => wrap(() => runBt('list')));
ipcMain.handle('bt:radio', (_e, on) => wrap(() => runBt('radio', on ? 'On' : 'Off')));
ipcMain.handle('bt:set', (_e, address, connect) => wrap(() => {
  if (!/^[0-9A-F]{12}$/i.test(address)) throw new Error('Endereço inválido');
  return runBt(connect ? 'connect' : 'disconnect', address);
}));

// ---------------------------------------------------------------- sobre a máquina
function runPs(file, args = [], timeoutMs = 60000) {
  const script = path.join(__dirname, file).replace('app.asar', 'app.asar.unpacked');
  return new Promise((resolve, reject) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], { windowsHide: true });
    let out = '';
    const kill = setTimeout(() => p.kill(), timeoutMs);
    p.stdout.on('data', (d) => { out += d; });
    p.on('error', reject);
    p.on('exit', () => {
      clearTimeout(kill);
      try { resolve(JSON.parse(out.trim().split(/\r?\n/).pop())); } catch { reject(new Error('Falha ao coletar informações')); }
    });
  });
}
let sysCache = {};
ipcMain.handle('sys:info', (_e, part) => wrap(async () => {
  if (sysCache[part] && Date.now() - sysCache[part].at < 5 * 60000) return sysCache[part].data;
  const data = IS_WIN ? await runPs('sysinfo.ps1', [part === 'slow' ? 'slow' : 'fast']) : await lx.sysinfo(part === 'slow' ? 'slow' : 'fast');
  if (part !== 'slow') data.platform = process.platform;
  if (part !== 'slow') {
    data.displays = screen.getAllDisplays().map((d) => ({
      size: `${Math.round(d.size.width * d.scaleFactor)}x${Math.round(d.size.height * d.scaleFactor)}`,
      scale: Math.round(d.scaleFactor * 100) + '%', hz: d.displayFrequency, primary: d.id === screen.getPrimaryDisplay().id, internal: d.internal,
    }));
    data.app = { jarvis: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath };
    try {
      const j = await (await fetch('https://ipwho.is/?fields=ip,city,region,country,connection', { signal: AbortSignal.timeout(6000) })).json();
      data.publicIp = { ip: j.ip, place: [j.city, j.region, j.country].filter(Boolean).join(', '), isp: j.connection?.isp || j.connection?.org };
    } catch { /* offline */ }
  }
  sysCache[part] = { at: Date.now(), data };
  return data;
}));
ipcMain.handle('sys:refresh', () => { sysCache = {}; return true; });

let tempsBusy = null;
ipcMain.handle('sys:temps', () => wrap(async () => {
  if (!IS_WIN) return lx.temps();
  if (!tempsBusy) tempsBusy = runPs('temps.ps1', [], 15000).finally(() => { tempsBusy = null; });
  return tempsBusy;
}));
let lastCpu = os.cpus();
ipcMain.handle('sys:live', () => {
  const now = os.cpus();
  let idle = 0, total = 0;
  now.forEach((c, i) => {
    const a = c.times, b = lastCpu[i]?.times || a;
    const t = Object.values(a).reduce((x, y) => x + y, 0) - Object.values(b).reduce((x, y) => x + y, 0);
    total += t; idle += a.idle - b.idle;
  });
  lastCpu = now;
  return {
    cpu: total ? Math.round(100 * (1 - idle / total)) : 0,
    mhz: now[0]?.speed,
    memTotal: os.totalmem(), memFree: os.freemem(),
    uptime: os.uptime(),
  };
});
ipcMain.handle('sys:export', async (_e, { text, html }) => {
  const r = await dialog.showSaveDialog(island, {
    title: 'Salvar relatório da máquina',
    defaultPath: path.join(app.getPath('desktop'), `Jarvis - ${os.hostname()} - ${new Date().toISOString().slice(0, 10)}.html`),
    filters: [{ name: 'Página (HTML)', extensions: ['html'] }, { name: 'Texto', extensions: ['txt'] }],
  });
  if (r.canceled) return false;
  fs.writeFileSync(r.filePath, /\.txt$/i.test(r.filePath) ? text : html, 'utf8');
  shell.showItemInFolder(r.filePath);
  return true;
});
ipcMain.handle('clipboard:write', (_e, text) => { clipboard.writeText(String(text)); return true; });

// ---------------------------------------------------------------- IA
async function aiChat(messages, { json = false } = {}) {
  const c = cfg.ai;
  const key = getKey(c.provider);
  if (!c.baseUrl || !c.model) throw new Error('Configure o bot em Ajustes.');
  if (!key && !PROVIDERS[c.provider]?.noKey) {
    throw new Error(`NEEDS_LOGIN:Conecte ${PROVIDERS[c.provider]?.name || c.provider} para conversar.`);
  }
  const body = { model: c.model, messages, temperature: json ? 0.1 : 0.6 };
  if (json) body.response_format = { type: 'json_object' };
  const res = await fetch(c.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) {
    const txt = (await res.text()).slice(0, 400);
    if (c.provider === 'free' && (res.status === 402 || res.status === 429)) {
      const wait = (txt.match(/after (\d+)s/) || [])[1];
      throw new Error(`NEEDS_LOGIN:O bot sem conta responde 1 vez a cada 45 segundos${wait ? ` (falta ${wait} s)` : ''}. Entre com uma conta grátis para conversar à vontade.`);
    }
    if (res.status === 401 || res.status === 403) throw new Error(`NEEDS_LOGIN:A chave de ${PROVIDERS[c.provider]?.name || c.provider} foi recusada. Entre de novo.`);
    throw new Error(`IA respondeu ${res.status}: ${txt.slice(0, 240)}`);
  }
  const j = await res.json();
  return j.choices?.[0]?.message?.content?.trim() || '';
}
// ---- "Entrar" num bot
const aiLogin = require('./ai-login');
const MODEL_PREF = {
  groq: [/llama-3\.3-70b/, /llama-4/, /llama/, /./],
  gemini: [/gemini-[\d.]+-flash$/, /flash/, /gemini/],
  openrouter: [/^meta\/muse.*:free$/, /:free$/],
  xai: [/grok-\d+-mini/, /grok/],
  openai: [/gpt-4o-mini/, /mini/, /gpt/],
};
/** Confere a chave e, se o modelo padrão sumiu do provedor, escolhe outro parecido. */
async function checkKeyAndModel(p, key) {
  const d = PROVIDERS[p];
  const r = await fetch(d.baseUrl + '/models', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(12000) });
  if (r.status === 401 || r.status === 403) throw new Error('Essa chave foi recusada pelo ' + d.name + '.');
  if (!r.ok) return d.model;
  const ids = ((await r.json()).data || []).map((m) => String(m.id).replace(/^models\//, ''));
  if (!ids.length || ids.includes(d.model)) return d.model;
  for (const rx of MODEL_PREF[p] || []) { const hit = ids.find((id) => rx.test(id)); if (hit) return hit; }
  return d.model;
}
ipcMain.handle('ai:connect', (_e, p, pastedKey) => wrap(async () => {
  const d = PROVIDERS[p];
  if (!d) throw new Error('Bot desconhecido.');
  if (d.noKey) { useProvider(p); saveConfigFile(); return publicConfig(); }
  let key = (pastedKey || '').trim();
  if (!key) key = p === 'openrouter' ? await aiLogin.openrouter() : await aiLogin.watchClipboard(p, d.keyUrl);
  const model = await checkKeyAndModel(p, key);
  setKey(p, key); useProvider(p); cfg.ai.model = model;
  saveConfigFile();
  island.show(); island.focus();
  return publicConfig();
}));
ipcMain.on('ai:connect-cancel', () => aiLogin.cancel());
ipcMain.handle('ai:chat', async (_e, messages) => wrap(() => aiChat(messages)));
ipcMain.handle('ai:json', async (_e, messages) => wrap(() => aiChat(messages, { json: true })));

async function wrap(fn) {
  try { return { ok: true, data: await fn() }; } catch (e) {
    const msg = e.message || String(e);
    return msg.startsWith('NEEDS_LOGIN:') ? { ok: false, error: msg.slice(12), needsLogin: true } : { ok: false, error: msg };
  }
}

// ---------------------------------------------------------------- voz → texto
ipcMain.handle('voice:transcribe', async (_e, { audio, mime }) => wrap(async () => {
  const prov = cfg.voice.stt;
  const conf = STT[prov];
  const key = getKey(prov);
  if (!conf) throw new Error('Provedor de voz inválido.');
  if (!key) throw new Error(`Para usar a voz, adicione a chave ${prov === 'groq' ? 'Groq (grátis)' : 'OpenAI'} em Ajustes.`);
  const form = new FormData();
  form.append('file', new Blob([Buffer.from(audio)], { type: mime }), 'voz.webm');
  form.append('model', conf.model);
  form.append('language', cfg.voice.lang || 'pt');
  form.append('response_format', 'json');
  const res = await fetch(conf.baseUrl + '/audio/transcriptions', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: form, signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Transcrição ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()).text || '').trim();
}));

// ---------------------------------------------------------------- pesquisa + resumo
const decodeEntities = (s) => s
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(+n)).trim();

async function searchDDG(q) {
  const res = await fetch('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
    body: 'q=' + encodeURIComponent(q) + '&kl=br-pt',
    signal: AbortSignal.timeout(10000),
  });
  const html = await res.text();
  const out = [];
  for (const block of html.split('class="result results_links').slice(1)) {
    if (/result--ad/.test(block.slice(0, 200))) continue;
    const a = block.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    let url = decodeEntities(a[1]);
    const ud = url.match(/[?&]uddg=([^&]+)/);
    if (ud) url = decodeURIComponent(ud[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    const sn = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    out.push({ title: decodeEntities(a[2]), url, snippet: sn ? decodeEntities(sn[1]) : '' });
    if (out.length >= 8) break;
  }
  return out;
}
async function searchWikipedia(q) {
  const u = 'https://pt.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=6&srsearch=' + encodeURIComponent(q);
  const j = await (await fetch(u, { headers: { 'User-Agent': 'Jarvis/0.1' }, signal: AbortSignal.timeout(8000) })).json();
  return (j.query?.search || []).map((r) => ({
    title: r.title, url: 'https://pt.wikipedia.org/wiki/' + encodeURIComponent(r.title.replace(/ /g, '_')),
    snippet: decodeEntities(r.snippet),
  }));
}
async function pageText(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) });
    if (!/text\/html/.test(res.headers.get('content-type') || '')) return '';
    const html = (await res.text()).slice(0, 600000);
    return decodeEntities(html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ').slice(0, 2500);
  } catch { return ''; }
}
const music = require('./music');
music.init({ getKey, setKey, cfg: () => cfg, save: saveConfigFile });
ipcMain.handle('music:search', (_e, q, source) => wrap(() => music.search(String(q || '').slice(0, 200), source)));
ipcMain.handle('music:play', (_e, item) => wrap(() => music.play(item)));
ipcMain.handle('music:spotify', (_e, action, arg) => wrap(async () => {
  if (action === 'connect') await music.spotifyConnect(arg);
  if (action === 'disconnect') music.spotifyDisconnect();
  if (action === 'source') { cfg.music.source = arg === 'spotify' ? 'spotify' : 'ytmusic'; saveConfigFile(); }
  return music.spotifyStatus();
}));

ipcMain.handle('search', async (_e, q) => wrap(async () => {
  let results = [];
  try { results = await searchDDG(q); } catch { /* tenta fallback */ }
  if (!results.length) results = await searchWikipedia(q);
  let summary = '', summaryError = '';
  try {
    const texts = await Promise.all(results.slice(0, 3).map((r) => pageText(r.url)));
    const sources = results.slice(0, 6).map((r, i) =>
      `[${i + 1}] ${r.title}\nURL: ${r.url}\nTrecho: ${r.snippet}\n${texts[i] ? 'Conteúdo: ' + texts[i] : ''}`).join('\n\n');
    summary = await aiChat([
      { role: 'system', content: 'Você resume resultados de pesquisa em português do Brasil. Seja direto: 3 a 6 frases ou tópicos curtos, cite as fontes como [1], [2]. Se as fontes não respondem, diga isso. Hoje é ' + new Date().toLocaleDateString('pt-BR') + '.' },
      { role: 'user', content: `Pergunta: ${q}\n\nFontes:\n${sources}` },
    ]);
  } catch (e) { summaryError = e.message; }
  return { results, summary, summaryError };
}));

// ---------------------------------------------------------------- clima (Open-Meteo, sem chave)
let geoCache = null;
async function locate() {
  if (cfg.weather.city) {
    if (geoCache?.query === cfg.weather.city) return geoCache;
    const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=' + encodeURIComponent(cfg.weather.city))).json();
    const r = j.results?.[0];
    if (!r) throw new Error('Cidade não encontrada: ' + cfg.weather.city);
    return (geoCache = { query: cfg.weather.city, lat: r.latitude, lon: r.longitude, name: r.name });
  }
  if (geoCache?.query === '') return geoCache;
  const j = await (await fetch('https://ipwho.is/?fields=latitude,longitude,city')).json();
  return (geoCache = { query: '', lat: j.latitude, lon: j.longitude, name: j.city });
}
ipcMain.handle('weather', async () => wrap(async () => {
  const g = await locate();
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${g.lat}&longitude=${g.lon}`
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day'
    + '&hourly=temperature_2m,weather_code,precipitation_probability'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&timezone=auto&forecast_days=7';
  const w = await (await fetch(u, { signal: AbortSignal.timeout(10000) })).json();
  return { place: g.name, ...w };
}));

// ---------------------------------------------------------------- apps arrastados
const newId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
// Ícones oficiais pelo shell do Windows (o mesmo que o Explorer usa), em lote
async function getIcons(paths, size = 96) {
  if (!paths.length) return {};
  if (!IS_WIN) return lx.getIcons(paths, size);
  const list = path.join(app.getPath('temp'), `jarvis-icons-${process.pid}-${Date.now()}.txt`);
  fs.writeFileSync(list, paths.join('\r\n'), 'utf8');
  try { return await runPs('icons.ps1', [String(size), list], 90000); } finally { fs.rmSync(list, { force: true }); }
}
// Ícone oficial de um site (o que o próprio site publica), maior disponível
async function siteIcon(pageUrl) {
  const html = await (await fetch(pageUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) })).text();
  const links = [...html.matchAll(/<link[^>]+>/gi)].map((m) => m[0]).filter((l) => /rel=["'][^"']*icon/i.test(l));
  const pick = links.map((l) => ({
    href: (l.match(/href=["']([^"']+)/) || [])[1],
    size: +((l.match(/sizes=["'](\d+)/) || [])[1] || (/apple-touch/i.test(l) ? 180 : 16)),
  })).filter((x) => x.href).sort((a, b) => b.size - a.size)[0];
  const href = new URL(pick?.href || '/favicon.ico', pageUrl).href;
  const r = await fetch(href, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('sem ícone');
  const type = r.headers.get('content-type') || 'image/png';
  return `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString('base64')}`;
}
async function describeMany(items) {
  const files = items.filter((i) => !/^https?:\/\//i.test(i));
  const icons = await getIcons(files, 96).catch(() => ({}));
  const out = [];
  for (const item of items) {
    if (/^https?:\/\//i.test(item)) {
      const u = new URL(item);
      let icon = '';
      try { icon = await siteIcon(u.origin + '/'); } catch { /* sem ícone */ }
      out.push({ id: newId(), type: 'url', name: u.hostname.replace(/^www\./, ''), url: item, icon });
      continue;
    }
    let target = item;
    if (/\.lnk$/i.test(item)) { try { target = shell.readShortcutLink(item).target || item; } catch { /* mantém */ } }
    const name = (/\.desktop$/.test(item) && lx?.parseDesktop(item)?.Name) || path.basename(item).replace(/\.(lnk|exe|url|appref-ms|bat|cmd|desktop|AppImage)$/i, '');
    out.push({ id: newId(), type: 'file', name, path: item, target, icon: icons[item] || '' });
  }
  return out;
}
async function addApps(items) {
  const fresh = [...new Set(items)].filter((it) => it && !cfg.apps.some((a) => a.path === it || a.url === it));
  cfg.apps.push(...await describeMany(fresh));
  saveConfigFile();
  return cfg.apps;
}
ipcMain.handle('apps:add', (_e, items) => addApps(items));

// Atalhos da Área de Trabalho e do Menu Iniciar para importar
let scanCache = null, scanAt = 0, scanRun = null;
async function scanShortcuts() {
  if (!IS_WIN) {
    const items = await lx.scanShortcuts();
    const icons = await lx.getIcons(items.map((i) => i.path));
    scanCache = items.map(({ iconName, ...i }) => ({ ...i, icon: icons[i.path] || '' }));
    scanAt = Date.now();
    return scanCache;
  }
  const roots = [
    ['Área de trabalho', app.getPath('desktop'), false],
    ['Área de trabalho', path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop'), false],
    ['Menu Iniciar', path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'), true],
    ['Menu Iniciar', path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), true],
  ];
  const junk = /uninstall|desinstal|readme|leia-me|help|ajuda|documenta|license|licen[cç]a|website|site da web|release notes|manual|support/i;
  const seen = new Set(), items = [];
  const walk = (dir, group, deep, depth = 0) => {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (deep && depth < 2) walk(p, group, deep, depth + 1); else if (!deep) items.push({ path: p, name: e.name, group, kind: 'pasta' }); continue; }
      if (/^desktop\.ini$/i.test(e.name) || /^~\$|^\./.test(e.name) || junk.test(e.name)) continue;
      if (deep && !/\.(lnk|url|appref-ms)$/i.test(e.name)) continue;
      const name = e.name.replace(/\.(lnk|url|appref-ms|exe)$/i, '');
      const key = group + '|' + name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ path: p, name, group, kind: /\.(lnk|exe|url|appref-ms)$/i.test(e.name) ? 'app' : 'arquivo' });
    }
  };
  for (const [g, d, deep] of roots) walk(d, g, deep);
  const rank = { app: 0, pasta: 1, arquivo: 2 };
  items.sort((a, b) => (a.group !== b.group ? (a.group === 'Área de trabalho' ? -1 : 1) : rank[a.kind] - rank[b.kind] || a.name.localeCompare(b.name, 'pt-BR')));
  const icons = await getIcons(items.map((i) => i.path), 48).catch(() => ({}));
  scanCache = items.map((i) => ({ ...i, icon: icons[i.path] || '' }));
  scanAt = Date.now();
  return scanCache;
}
function scanShortcutsCached() {
  if (scanCache && Date.now() - scanAt < 10 * 60000) return Promise.resolve(scanCache);
  if (!scanRun) scanRun = scanShortcuts().finally(() => { scanRun = null; });
  return scanRun;
}
ipcMain.handle('apps:scan', async () => {
  const list = await scanShortcutsCached();
  return list.map((i) => ({ ...i, added: cfg.apps.some((a) => a.path === i.path) }));
});

// Ícones oficiais dos serviços (WhatsApp, Teams, Spotify, YouTube), em cache
const SERVICES = {
  whatsapp: 'https://web.whatsapp.com/', teams: 'https://teams.microsoft.com/v2/',
  tiktok: 'https://www.tiktok.com/', instagram: 'https://www.instagram.com/', x: 'https://x.com/',
  spotify: 'https://open.spotify.com/', youtube: 'https://www.youtube.com/', ytmusic: 'https://music.youtube.com/',
  openrouter: 'https://openrouter.ai/', groq: 'https://groq.com/', gemini: 'https://gemini.google.com/',
  xai: 'https://grok.com/', ollama: 'https://ollama.com/', free: 'https://pollinations.ai/',
};
let serviceIcons = null;
ipcMain.handle('icons:services', async () => {
  const file = path.join(app.getPath('userData'), 'service-icons.json');
  if (!serviceIcons) { try { serviceIcons = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { serviceIcons = {}; } }
  const stale = !serviceIcons._at || Date.now() - serviceIcons._at > 7 * 86400000;
  const missing = Object.keys(SERVICES).filter((k) => stale || !serviceIcons[k]);
  if (missing.length) {
    await Promise.all(missing.map(async (k) => { try { serviceIcons[k] = await siteIcon(SERVICES[k]); } catch { /* offline */ } }));
    serviceIcons._at = Date.now();
    try { fs.writeFileSync(file, JSON.stringify(serviceIcons)); } catch { /* ignore */ }
  }
  return serviceIcons;
});
ipcMain.on('open:path', (_e, p) => { if (p && fs.existsSync(p)) shell.showItemInFolder(p); });
ipcMain.handle('apps:pick', async (_e, folder) => {
  const r = await dialog.showOpenDialog(island, {
    title: folder ? 'Escolha uma pasta' : 'Escolha apps, atalhos ou arquivos',
    defaultPath: folder ? app.getPath('home') : IS_WIN ? path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs') : '/usr/share/applications',
    properties: folder ? ['openDirectory'] : ['openFile', 'multiSelections'],
    filters: folder ? [] : [{ name: 'Apps e atalhos', extensions: IS_WIN ? ['exe', 'lnk', 'url', 'appref-ms', 'bat', 'cmd'] : ['desktop', 'AppImage', 'sh'] }, { name: 'Todos os arquivos', extensions: ['*'] }],
  });
  if (r.canceled) return cfg.apps;
  return addApps(r.filePaths);
});
ipcMain.handle('apps:remove', (_e, id) => { cfg.apps = cfg.apps.filter((a) => a.id !== id); saveConfigFile(); return cfg.apps; });
ipcMain.handle('apps:rename', (_e, id, name) => { const a = cfg.apps.find((x) => x.id === id); if (a) a.name = name; saveConfigFile(); return cfg.apps; });
ipcMain.handle('apps:launch', async (_e, id, files = []) => wrap(async () => {
  const a = cfg.apps.find((x) => x.id === id);
  if (!a) throw new Error('App não encontrado');
  if (a.type === 'url') return shell.openExternal(a.url);
  const exe = a.target || a.path;
  if (!IS_WIN) {
    let st = null; try { st = fs.statSync(exe); } catch { throw new Error('Arquivo não encontrado'); }
    if (/\.desktop$/.test(exe) || (st.isFile() && st.mode & 0o111)) { lx.launch(exe, files); return true; }
  }
  if (files.length && /\.exe$/i.test(exe)) {
    spawn(exe, files, { detached: true, stdio: 'ignore', cwd: path.dirname(exe) }).unref();
    return true;
  }
  const err = await shell.openPath(a.path);
  if (err) throw new Error(err);
  return true;
}));

// ---------------------------------------------------------------- notificações do celular (ntfy)
let ntfyAbort;
const recentNotifs = [];
function pushNotif(n) {
  const key = `${n.title}|${n.body}`.toLowerCase();
  const now = Date.now();
  while (recentNotifs.length && now - recentNotifs[0].t > 10000) recentNotifs.shift();
  if (recentNotifs.some((r) => r.key === key)) return;
  recentNotifs.push({ key, t: now });
  island?.webContents.send('notify', { id: newId(), time: now, ...n });
}
async function startNtfy() {
  ntfyAbort?.abort();
  const { server, topic } = cfg.ntfy;
  if (!topic) return;
  const ac = new AbortController();
  ntfyAbort = ac;
  try {
    const res = await fetch(`${server.replace(/\/$/, '')}/${encodeURIComponent(topic)}/json`, { signal: ac.signal });
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        try {
          const m = JSON.parse(line);
          if (m.event === 'message' && !(m.tags || []).includes('from-jarvis') && !/^Jarvis$/.test(m.title || '')) {
            pushNotif({ source: 'celular', title: m.title || 'Celular', body: m.message || '', time: (m.time || 0) * 1000 || Date.now() });
          }
        } catch { /* keepalive */ }
      }
    }
  } catch { /* reconecta abaixo */ }
  if (!ac.signal.aborted) setTimeout(startNtfy, 5000);
}
ipcMain.handle('ntfy:send', async (_e, text) => wrap(async () => {
  const { server, topic } = cfg.ntfy;
  const res = await fetch(`${server.replace(/\/$/, '')}/${encodeURIComponent(topic)}`, {
    method: 'POST', body: text, headers: { Title: 'Jarvis', Tags: 'from-jarvis,computer' },
  });
  if (!res.ok) throw new Error('ntfy ' + res.status);
  return true;
}));

// ---------------------------------------------------------------- chats
ipcMain.on('webview:notify', (_e, n) => {
  const source = /whatsapp/.test(n.host) ? 'whatsapp' : /teams|microsoft|live|cloud/.test(n.host) ? 'teams' : n.host;
  pushNotif({ source, title: n.title, body: n.body, replyable: true, chat: n.title });
});

// ---------------------------------------------------------------- notificações do Windows
// (celular via "Vincular ao Celular", WhatsApp Desktop, apps e navegadores)
let notifProc;
const notifLogos = {};
function onSystemNotif(n) {
  if (n.error || !n.app || /^(jarvis|electron)$/i.test(n.app)) return;
  if (n.logo) notifLogos[n.aumid] = n.logo;
  const id = `${n.app} ${n.aumid}`;
  const source = /vincular|phone link|your phone|seu telefone|kde ?connect|gsconnect/i.test(id) ? 'celular'
    : /whatsapp/i.test(id) ? 'whatsapp' : /teams/i.test(id) ? 'teams' : 'app';
  pushNotif({ source, app: n.app, icon: notifLogos[n.aumid] || null, title: n.title, body: n.body,
    replyable: source === 'whatsapp' || source === 'teams', chat: n.title });
}
function startNotif() {
  if (!cfg.notif.windows) return;
  if (!IS_WIN) { notifProc = lx.startNotif(onSystemNotif); return; }
  notifProc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath('notif.ps1')], { windowsHide: true });
  readline.createInterface({ input: notifProc.stdout }).on('line', (line) => {
    let n; try { n = JSON.parse(line); } catch { return; }
    onSystemNotif(n);
  });
  notifProc.on('exit', () => { notifProc = null; if (!quitting && cfg.notif.windows) setTimeout(startNotif, 5000); });
}
const psPath = (f) => path.join(__dirname, f).replace('app.asar', 'app.asar.unpacked');

// ---------------------------------------------------------------- ligação do Teams fora do Jarvis
// (no Jarvis o controle é direto na página; fora, detectamos pelo microfone em uso)
let extCall = { inCall: false };
function regInUse(kind) {
  return new Promise((resolve) => {
    execFile('reg', ['query', `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\${kind}`, '/s'], { windowsHide: true }, (err, out) => {
      if (err) return resolve([]);
      const users = []; let key = '', start = false;
      for (const line of out.split(/\r?\n/)) {
        if (/^HKEY/.test(line)) { key = line.trim(); start = false; }
        else if (/LastUsedTimeStart\s+REG_QWORD\s+0x[1-9a-f]/i.test(line)) start = true;
        else if (start && /LastUsedTimeStop\s+REG_QWORD\s+0x0\s*$/i.test(line)) users.push(key);
      }
      resolve(users);
    });
  });
}
function cleanTeamsTitle(t) {
  return t.trim()
    .replace(/^\(\d+\)\s*/, '')
    .replace(/^(Chat|Bate-papo|Reunião|Meeting|Chamada|Call)\s*\|\s*/i, '')
    .replace(/\s*[|\-–]\s*(Microsoft Teams|Teams).*$/i, '')
    .replace(/\s*[-–]\s*(Google Chrome|Microsoft​? Edge|Pessoal|Trabalho|Perfil.*)$/i, '')
    .trim();
}
function teamsWindowTitle() {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-Process | Where-Object { $_.MainWindowTitle -match 'Teams' } | Select-Object -First 1).MainWindowTitle"],
      { windowsHide: true, encoding: 'utf8' }, (_e, out) => resolve(cleanTeamsTitle(out || '')));
  });
}
// Worker que fica aberto e lê/aperta os botões reais da reunião do Teams (UI Automation)
let callProc = null; const callQueue = [];
function callCmd(cmd, timeoutMs = 8000) {
  if (!callProc) {
    callProc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psPath('call.ps1')], { windowsHide: true });
    readline.createInterface({ input: callProc.stdout }).on('line', (line) => {
      const job = callQueue.shift(); if (!job) return;
      clearTimeout(job.t);
      try { job.resolve(JSON.parse(line)); } catch { job.resolve({ ok: false }); }
    });
    callProc.on('exit', () => { callProc = null; while (callQueue.length) { const j = callQueue.shift(); clearTimeout(j.t); j.resolve({ ok: false }); } });
  }
  return new Promise((resolve) => {
    const job = { resolve, t: setTimeout(() => { const i = callQueue.indexOf(job); if (i >= 0) callQueue.splice(i, 1); resolve({ ok: false, error: 'tempo esgotado' }); }, timeoutMs) };
    callQueue.push(job);
    callProc.stdin.write(cmd + '\n');
  });
}
function applyCallState(s) {
  if (s && s.found && s.inCall) {
    if (!extCall.inCall) extCall = { inCall: true, since: Date.now() };
    extCall = { ...extCall, muted: s.muted, video: s.video, title: cleanTeamsTitle(s.title || ''), source: 'external', real: true };
    return true;
  }
  return false;
}
let teamsIncoming = null;
async function pollExternalCall() {
  if (IS_WIN) {
    try {
      const s = await callCmd('state');
      // chamada recebida no Teams do PC/navegador: avisa a ilha para mostrar Atender/Recusar
      const inc = s && s.incoming ? { service: 'teams', caller: s.caller || '', external: true } : null;
      if (JSON.stringify(inc) !== JSON.stringify(teamsIncoming)) { teamsIncoming = inc; island?.webContents.send('call:incoming', inc); }
      if (inc) { setTimeout(pollExternalCall, 1200); return; }
      if (applyCallState(s)) {
        island?.webContents.send('call:external', extCall);
        setTimeout(pollExternalCall, 1500);
        return;
      }
    } catch { /* cai na detecção pelo microfone */ }
  }
  if (!IS_WIN) {
    try {
      const title = (await lx.micInUse()) ? cleanTeamsTitle(await lx.teamsWindowTitle()) : '';
      if (title) { if (!extCall.inCall) extCall = { inCall: true, since: Date.now(), muted: null }; extCall = { ...extCall, title, source: 'external' }; }
      else extCall = { inCall: false };
      island?.webContents.send('call:external', extCall);
    } catch { /* ignore */ }
    setTimeout(pollExternalCall, 4000);
    return;
  }
  try {
    const mic = await regInUse('microphone');
    const teamsApp = mic.some((k) => /MSTeams|ms-teams|Teams\.exe/i.test(k));
    const browser = mic.some((k) => /msedge|chrome|firefox|brave|opera/i.test(k));
    let inCall = teamsApp, title = '';
    if (!inCall && browser) { title = await teamsWindowTitle(); inCall = !!title; }
    if (inCall) {
      const cam = await regInUse('webcam');
      const video = cam.some((k) => /MSTeams|ms-teams|Teams\.exe|msedge|chrome|firefox|brave|opera/i.test(k));
      if (!extCall.inCall) extCall = { inCall: true, since: Date.now(), muted: null };
      extCall = { ...extCall, video, title, source: 'external' };
    } else extCall = { inCall: false };
    island?.webContents.send('call:external', extCall);
  } catch { /* ignore */ }
  setTimeout(pollExternalCall, extCall.inCall ? 2500 : 4000);
}
ipcMain.handle('call:external', async (_e, action) => wrap(async () => {
  if (!IS_WIN) { const r = await lx.callKey(action); if (action === 'mute' && extCall.inCall) extCall.muted = !extCall.muted; return r; }
  const r = await callCmd(action);
  if (!r.ok) throw new Error(r.error || 'Não achei a reunião do Teams');
  if (applyCallState(r)) island?.webContents.send('call:external', extCall);
  if (r.via === 'keys' || action === 'focus') setTimeout(() => island?.focus(), 400);
  return r;
}));
// estado da ligação (vindo da ilha) para o celular
let callState = { inCall: false };
ipcMain.on('call:state', (_e, s) => { callState = s; });

// ---------------------------------------------------------------- celular (QR)
let phoneSrv;
const pendingCmds = {};
function startPhone() {
  phoneSrv = phone.start({
    token: () => cfg.phone.token,
    state: () => ({
      pc: os.hostname(),
      media: lastMedia.none ? null : {
        title: lastMedia.title, artist: lastMedia.artist, status: lastMedia.status,
        appName: lastMedia.appName, appIcon: lastMedia.appIcon, artId: lastMedia.artId,
      },
      call: callState,
      ntfy: { server: cfg.ntfy.server, topic: cfg.ntfy.topic },
    }),
    art: () => lastArt,
    onHello: (name) => {
      if (cfg.phone.lastDevice !== name) { cfg.phone.lastDevice = name; saveConfigFile(); }
      island?.webContents.send('phone:hello', name);
    },
    onMedia: (cmd) => { if (['toggle', 'next', 'prev', 'volup', 'voldown', 'mute'].includes(cmd)) mediaProc?.stdin.write(cmd + '\n'); },
    onCall: (cmd) => island?.webContents.send('call:remote', cmd),
    onText: (text) => {
      if (/^https?:\/\/\S+$/i.test(text.trim())) {
        shell.openExternal(text.trim());
        pushNotif({ source: 'celular', title: 'Link aberto do celular', body: text.trim() });
      } else {
        clipboard.writeText(text);
        pushNotif({ source: 'celular', title: 'Texto copiado do celular', body: text });
      }
    },
    onFile: (dest) => pushNotif({ source: 'celular', title: 'Arquivo recebido do celular', body: path.basename(dest), file: dest }),
    onCommand: (text) => new Promise((resolve) => {
      const id = newId();
      pendingCmds[id] = resolve;
      island?.webContents.send('remote:command', { id, text });
      setTimeout(() => { if (pendingCmds[id]) { pendingCmds[id]('Feito.'); delete pendingCmds[id]; } }, 25000);
    }),
    onLock: () => (IS_WIN ? spawn('rundll32.exe', ['user32.dll,LockWorkStation'], { windowsHide: true }) : lx.lock()),
    onPhoneLink: () => (IS_WIN ? shell.openExternal('ms-phone:') : shell.openExternal('https://kdeconnect.kde.org/')),
    onNtfyTest: async () => {
      try {
        const r = await fetch(`${cfg.ntfy.server.replace(/\/$/, '')}/${encodeURIComponent(cfg.ntfy.topic)}`, {
          method: 'POST', body: 'Teste do Jarvis: os avisos do PC chegam aqui.', headers: { Title: 'Jarvis', Tags: 'from-jarvis' },
        });
        return r.ok;
      } catch { return false; }
    },
  });
  // regra de firewall só para a rede local (precisa de administrador; feita uma vez)
  if (IS_WIN && !cfg.phone.fw) {
    execFile('netsh', ['advfirewall', 'firewall', 'add', 'rule', 'name=Jarvis (celular)', 'dir=in', 'action=allow',
      'protocol=TCP', 'localport=47800-47820', 'remoteip=localsubnet', 'profile=any'], { windowsHide: true }, (err) => {
      if (!err) { cfg.phone.fw = true; saveConfigFile(); }
    });
  }
}
ipcMain.on('remote:reply', (_e, { id, text }) => { pendingCmds[id]?.(text || 'Feito.'); delete pendingCmds[id]; });
async function phoneInfo() {
  const url = phoneSrv.url();
  const qr = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
  return { url, qr, device: cfg.phone.lastDevice };
}
ipcMain.handle('phone:info', () => phoneInfo());
ipcMain.handle('phone:reset', () => { cfg.phone.token = crypto.randomBytes(16).toString('hex'); cfg.phone.lastDevice = ''; saveConfigFile(); return phoneInfo(); });

app.on('web-contents-created', (_e, wc) => {
  wc.on('will-attach-webview', (_ev, prefs, params) => {
    // o aviso de notificações só vale para WhatsApp e Teams
    if (params.partition !== 'persist:social') prefs.preload = path.join(__dirname, 'webview-preload.js');
    prefs.contextIsolation = true;
    prefs.nodeIntegration = false;
    prefs.backgroundThrottling = false;
  });
  // Janelas do próprio WhatsApp/Teams (ex.: a janela da chamada) abrem no Jarvis;
  // links para outros sites vão para o navegador padrão.
  wc.setWindowOpenHandler(({ url }) => {
    const svc = chatService(wc);
    let host = '';
    try { host = new URL(url).hostname; } catch { /* about:blank */ }
    const own = svc && (url === 'about:blank' || url === '' || (svc === 'whatsapp' ? /(^|\.)whatsapp\.(com|net)$/.test(host) : /teams\.(microsoft|live)\.com$|(^|\.)microsoft\.com$|(^|\.)skype\.com$/.test(host)));
    if (own) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 460, height: 760, minWidth: 360, minHeight: 480, backgroundColor: '#000000', autoHideMenuBar: true,
          title: svc === 'whatsapp' ? 'Ligação do WhatsApp' : 'Teams', icon: path.join(__dirname, 'build', 'icon.png'),
        },
      };
    }
    // Social: login (Google, Apple, Facebook…) abre numa janelinha do Jarvis, para a conta ficar salva aqui
    if (isSocial(wc) && /^https:/.test(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, backgroundColor: '#000000', autoHideMenuBar: true, title: 'Entrar', icon: path.join(__dirname, 'build', 'icon.png') } };
    }
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('did-create-window', (win) => {
    if (isSocial(wc)) {
      loginWins.add(win);
      win.setAlwaysOnTop(true, 'screen-saver');
      win.focus();
      win.on('closed', () => loginWins.delete(win));
      return;
    }
    if (chatService(wc) !== 'whatsapp') return;
    waCallWin = win;
    win.setAlwaysOnTop(false);
    win.on('closed', () => { if (waCallWin === win) { waCallWin = null; island?.webContents.send('wa:callwin', false); } });
    island?.webContents.send('wa:callwin', true);
  });
});
let waCallWin = null;
const loginWins = new Set();
function isSocial(wc) {
  try { return wc.session === session.fromPartition('persist:social'); } catch { return false; }
}
function chatService(wc) {
  try {
    if (wc.session === session.fromPartition('persist:whatsapp')) return 'whatsapp';
    if (wc.session === session.fromPartition('persist:teams')) return 'teams';
  } catch { /* antes do app pronto */ }
  return '';
}
// Botões da chamada do WhatsApp Web (na janela da chamada ou na própria página)
const WA_CALL_JS = String.raw`(async (act) => {
  const norm = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const btns = [...document.querySelectorAll('button, [role="button"]')].map((b) => ({ b, l: norm(b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent) }));
  const find = (rx, not) => btns.find((x) => rx.test(x.l) && !(not && not.test(x.l)));
  const end = find(/encerrar|desligar|end call|hang ?up|leave call|sair da chamada/);
  const accept = find(/^aceitar|^atender|^accept|^answer/);
  const decline = find(/^recusar|^rejeitar|^decline|^ignore|^ignorar/);
  const mic = find(/microfone|microphone|\bmic\b|mudo|mute/);
  const cam = find(/camera|video/, /chamada de video|video call/);
  const share = find(/compartilhar|share screen|apresentar/);
  const pressed = (x) => x && (x.b.getAttribute('aria-pressed') === 'true' || x.b.getAttribute('aria-checked') === 'true');
  const muted = mic ? (/ativar|unmute|ligar|turn on/.test(mic.l) || (pressed(mic) && /mudo|mute/.test(mic.l))) : null;
  const video = cam ? (/desativar|desligar|turn off|stop|parar/.test(cam.l)) : null;
  const click = (x) => { if (!x) return false; x.b.click(); return true; };
  let ok = true;
  if (act === 'mute') ok = click(mic); else if (act === 'video') ok = click(cam); else if (act === 'share') ok = click(share);
  else if (act === 'leave') ok = click(end); else if (act === 'accept') ok = click(accept); else if (act === 'decline') ok = click(decline);
  const title = (document.title || '').replace(/^\(\d+\)\s*/, '').replace(/\s*[-|]\s*WhatsApp.*$/i, '').trim();
  return { ok, inCall: !!end, incoming: !end && !!accept, muted, video, canShare: !!share, title };
})`;
const waGuest = () => webContents.getAllWebContents().find((w) => !w.isDestroyed() && w.getType() === 'webview' && chatService(w) === 'whatsapp');
/** Lê/aperta os botões da chamada do WhatsApp: na janela da chamada, se houver, senão na página (chamada recebida). */
ipcMain.handle('wa:call', async (_e, act) => {
  const win = waCallWin && !waCallWin.isDestroyed() ? waCallWin : null;
  if (act === 'focus') { if (win) { win.show(); win.focus(); } return { ok: !!win, inCall: !!win }; }
  const targets = [win?.webContents, waGuest()].filter(Boolean);
  let best = { ok: false, inCall: false, incoming: false };
  for (const wc of targets) {
    try {
      const r = await Promise.race([wc.executeJavaScript(`${WA_CALL_JS}(${JSON.stringify(act || 'state')})`, true), new Promise((res) => setTimeout(() => res(null), 2500))]);
      if (r && (r.inCall || r.incoming)) return { ...r, window: wc === win?.webContents };
      if (r) best = { ...best, ...r, ok: best.ok || r.ok };
    } catch { /* página ainda carregando */ }
  }
  return { ...best, inCall: !!win || best.inCall, window: !!win };
});

// ---------------------------------------------------------------- ipc gerais
ipcMain.handle('config:get', () => publicConfig());
ipcMain.handle('config:save', (_e, patch) => {
  const { keys, ...rest } = patch || {};
  for (const [p, k] of Object.entries(keys || {})) if (k !== undefined) setKey(p, k.trim());
  const oldTopic = cfg.ntfy.topic + cfg.ntfy.server;
  const oldCity = cfg.weather.city;
  cfg = merge(cfg, rest);
  saveConfigFile();
  if (cfg.ntfy.topic + cfg.ntfy.server !== oldTopic) startNtfy();
  if (cfg.weather.city !== oldCity) geoCache = null;
  setAutostart(!!cfg.autostart);
  return publicConfig();
});
ipcMain.handle('island:resize', (_e, w, h, mode) => resizeIsland(w, h, mode));
ipcMain.handle('island:mini', (_e, on) => { cfg.ui.mini = !!on; saveConfigFile(); buildTrayMenu(); return cfg.ui.mini; });
ipcMain.on('open:external', (_e, url) => {
  if (!/^(https?|spotify|mailto|ms-settings|ms-settings-connectabledevices|whatsapp|msteams):/i.test(url)) return;
  // WhatsApp/Teams do PC: se não estiver instalado, abre o de dentro do Jarvis
  if (/^(whatsapp|msteams):/i.test(url)) {
    const svc = /^whatsapp/i.test(url) ? 'whatsapp' : 'teams';
    if (!app.getApplicationNameForProtocol(url.split(':')[0] + '://')) return openChat(svc);
    if (svc === 'whatsapp' && IS_WIN) {
      // WhatsApp fica escondido na bandeja: o protocolo traz a janela para frente
      return shell.openExternal('whatsapp://');
    }
    return shell.openExternal(url);
  }
  if (!IS_WIN && /^ms-settings/i.test(url)) {
    // painéis de Bluetooth do Linux, o primeiro que existir
    const tool = [['gnome-control-center', ['bluetooth']], ['blueman-manager', []], ['systemsettings', ['kcm_bluetooth']], ['blueberry', []]].find(([c]) => lx.has(c));
    if (tool) spawn(tool[0], tool[1], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (!IS_WIN && /^spotify:/i.test(url)) { shell.openExternal(url).catch(() => shell.openExternal('https://open.spotify.com/search/' + url.split(':').pop())); return; }
  shell.openExternal(url);
});
ipcMain.on('app:quit', () => { quitting = true; app.quit(); });

// ---------------------------------------------------------------- iniciar com o Windows
// O .exe pede administrador; um item comum de inicialização mostraria o aviso do
// UAC a cada login. Uma tarefa agendada com "privilégios mais altos" abre direto.
function setAutostart(on) {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  if (!IS_WIN) { try { lx.setAutostart(on, exe, app.isPackaged ? [] : [`"${app.getAppPath()}"`]); } catch { /* ignore */ } return; }
  if (!app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: [app.getAppPath()] });
    return;
  }
  const args = on
    ? ['/Create', '/F', '/TN', 'Jarvis', '/SC', 'ONLOGON', '/RL', 'HIGHEST', '/DELAY', '0000:10', '/TR', `"\\"${exe}\\""`]
    : ['/Delete', '/F', '/TN', 'Jarvis'];
  // aspas no formato que o schtasks espera: /TR "\"C:\caminho com espaço\app.exe\""
  spawn('schtasks.exe', args, { windowsHide: true, windowsVerbatimArguments: true }).on('exit', (code) => {
    if (code !== 0 && on) app.setLoginItemSettings({ openAtLogin: true, path: exe });
  });
}

// ---------------------------------------------------------------- ciclo de vida
app.whenReady().then(() => {
  loadConfig();
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'notifications', 'clipboard-sanitized-write'].includes(perm)));
  // WhatsApp e Teams dentro do Jarvis: microfone, câmera, tela e alto-falante liberados (para ligações)
  const CHAT_PERMS = ['media', 'display-capture', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'speaker-selection', 'idle-detection', 'window-management'];
  for (const part of ['persist:whatsapp', 'persist:teams']) {
    const ses = session.fromPartition(part);
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(CHAT_PERMS.includes(perm)));
    ses.setPermissionCheckHandler((_wc, perm) => CHAT_PERMS.includes(perm) || perm === 'microphone' || perm === 'camera' || perm === 'audioCapture' || perm === 'videoCapture');
  }
  createIsland();
  createTray();
  if (!process.env.JARVIS_NOMEDIA) startMedia();
  startNtfy();
  if (!process.env.JARVIS_NOCALL) startNotif();
  startPhone();
  if (!process.env.JARVIS_NOCALL) setTimeout(pollExternalCall, 5000);
  setTimeout(() => scanShortcutsCached().catch(() => {}), 20000); // deixa o “Importar atalhos” instantâneo
  // compartilhar tela no Teams e no WhatsApp dentro do Jarvis: usa a tela principal
  for (const part of ['persist:teams', 'persist:whatsapp']) {
    session.fromPartition(part).setDisplayMediaRequestHandler(async (_req, cb) => {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      cb(sources[0] ? { video: sources[0], audio: 'loopback' } : {});
    });
  }
  // apps antigos com ícone genérico: busca o ícone oficial de novo
  const old = cfg.apps.filter((a) => a.type === 'file' && (!a.icon || a.icon.length < 3000));
  if (old.length) getIcons(old.map((a) => a.path), 96).then((r) => { old.forEach((a) => { if (r[a.path]) a.icon = r[a.path]; }); saveConfigFile(); island?.webContents.send('apps:changed', cfg.apps); }).catch(() => {});
  globalShortcut.register('CommandOrControl+Alt+J', () => toggleExpand('toggle'));
  globalShortcut.register('CommandOrControl+Alt+Space', () => island.webContents.send('voice:ptt'));
});
app.on('second-instance', () => toggleExpand('open'));
app.on('before-quit', () => { quitting = true; mediaProc?.kill(); notifProc?.kill(); callProc?.kill(); ntfyAbort?.abort(); phoneSrv?.close(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => {});
