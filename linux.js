// Equivalentes Linux dos scripts PowerShell do Windows. Cada função devolve o mesmo
// formato que o script .ps1 correspondente, para a interface não precisar saber o sistema.
// Ferramentas usadas quando existem: playerctl, pactl, bluetoothctl, nmcli, lspci, lsblk,
// dbus-monitor, xdotool, loginctl. Sem elas, o recurso some sem quebrar o resto.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const readline = require('readline');

const run = (cmd, args = [], timeout = 8000) => new Promise((resolve) => {
  execFile(cmd, args, { timeout, encoding: 'utf8', maxBuffer: 8 << 20 }, (err, out) => resolve(err && !out ? '' : String(out || '')));
});
const has = (cmd) => process.env.PATH.split(':').some((d) => { try { fs.accessSync(path.join(d, cmd), fs.constants.X_OK); return true; } catch { return false; } });
const read = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch { return null; } };
const GB = (bytes) => (bytes == null || isNaN(bytes) ? null : Math.round((bytes / 1073741824) * 10) / 10);

// ---------------------------------------------------------------- ícones de apps (tema de ícones freedesktop)
const ICON_DIRS = () => [
  path.join(os.homedir(), '.local/share/icons'), path.join(os.homedir(), '.icons'),
  '/usr/share/icons', '/usr/local/share/icons', '/var/lib/flatpak/exports/share/icons',
  path.join(os.homedir(), '.local/share/flatpak/exports/share/icons'), '/var/lib/snapd/desktop/icons', '/usr/share/pixmaps',
];
const iconCache = new Map();
function findIconFile(name) {
  if (!name) return null;
  if (path.isAbsolute(name)) return fs.existsSync(name) ? name : null;
  if (iconCache.has(name)) return iconCache.get(name);
  let best = null, bestScore = -1;
  const themes = ['hicolor', 'Papirus', 'Adwaita', 'breeze', 'Yaru', ''];
  for (const base of ICON_DIRS()) {
    if (!fs.existsSync(base)) continue;
    if (base.endsWith('pixmaps') || base.endsWith('snapd/desktop/icons')) {
      for (const ext of ['png', 'svg', 'xpm']) {
        const p = path.join(base, `${name}.${ext}`);
        if (fs.existsSync(p) && ext !== 'xpm' && bestScore < 10) { best = p; bestScore = 10; }
      }
      continue;
    }
    for (const theme of themes) {
      const tdir = path.join(base, theme);
      let sizes = [];
      try { sizes = fs.readdirSync(tdir); } catch { continue; }
      for (const size of sizes) {
        for (const cat of ['apps', '']) {
          for (const ext of ['png', 'svg']) {
            const p = path.join(tdir, size, cat, `${name}.${ext}`);
            if (!fs.existsSync(p)) continue;
            const px = size === 'scalable' ? 512 : parseInt(size, 10) || 0;
            // PNG entre 64 e 256 é o ideal; SVG serve como alternativa
            const score = ext === 'png' ? (px >= 64 && px <= 256 ? 1000 + px : px) : 600;
            if (score > bestScore) { best = p; bestScore = score; }
          }
        }
      }
    }
    if (bestScore >= 1000) break;
  }
  iconCache.set(name, best);
  return best;
}
function iconDataUrl(file) {
  if (!file) return '';
  try {
    const buf = fs.readFileSync(file);
    const type = file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch { return ''; }
}

// ---------------------------------------------------------------- .desktop
function parseDesktop(file) {
  const txt = read(file);
  if (!txt) return null;
  const out = {};
  let inMain = false;
  const lang = (process.env.LANG || '').split('.')[0];
  for (const line of txt.split('\n')) {
    if (/^\[.*\]$/.test(line)) { inMain = line === '[Desktop Entry]'; continue; }
    if (!inMain) continue;
    const m = line.match(/^([A-Za-z]+)(\[([^\]]+)\])?=(.*)$/);
    if (!m) continue;
    const [, k, , l, v] = m;
    if (!l) { if (!(k in out)) out[k] = v; } else if (l === lang || l === lang.split('_')[0]) out[k + '@l'] = v;
  }
  return { ...out, Name: out['Name@l'] || out.Name };
}
const APP_DIRS = () => [
  path.join(os.homedir(), '.local/share/applications'), '/usr/share/applications', '/usr/local/share/applications',
  '/var/lib/flatpak/exports/share/applications', path.join(os.homedir(), '.local/share/flatpak/exports/share/applications'),
  '/var/lib/snapd/desktop/applications',
];
function desktopDir() {
  const cfg = read(path.join(os.homedir(), '.config/user-dirs.dirs'));
  const m = cfg && cfg.match(/XDG_DESKTOP_DIR="([^"]+)"/);
  return m ? m[1].replace('$HOME', os.homedir()) : path.join(os.homedir(), 'Desktop');
}

/** Atalhos para importar: Área de trabalho + apps instalados (.desktop). */
async function scanShortcuts() {
  const items = [], seen = new Set();
  const desk = desktopDir();
  let ents = [];
  try { ents = fs.readdirSync(desk, { withFileTypes: true }); } catch { /* sem área de trabalho */ }
  for (const e of ents) {
    if (e.name.startsWith('.') || e.name.startsWith('~$')) continue;
    const p = path.join(desk, e.name);
    if (e.isDirectory()) { items.push({ path: p, name: e.name, group: 'Área de trabalho', kind: 'pasta' }); continue; }
    const d = e.name.endsWith('.desktop') ? parseDesktop(p) : null;
    items.push({ path: p, name: d?.Name || e.name, group: 'Área de trabalho', kind: d ? 'app' : 'arquivo', iconName: d?.Icon });
  }
  for (const dir of APP_DIRS()) {
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.desktop')); } catch { continue; }
    for (const f of files) {
      if (seen.has(f)) continue;
      seen.add(f);
      const d = parseDesktop(path.join(dir, f));
      if (!d || d.Type !== 'Application' || d.NoDisplay === 'true' || d.Hidden === 'true' || !d.Name) continue;
      items.push({ path: path.join(dir, f), name: d.Name, group: 'Menu de aplicativos', kind: 'app', iconName: d.Icon });
    }
  }
  return items;
}

/** Ícones dos caminhos (mesmo retorno do icons.ps1: caminho -> data URL). */
async function getIcons(paths) {
  const out = {};
  for (const p of paths) {
    let name = null;
    if (p.endsWith('.desktop')) name = parseDesktop(p)?.Icon;
    else if (p.startsWith('app:')) name = p.slice(4);
    else {
      try {
        const st = fs.statSync(p);
        if (st.isDirectory()) name = 'folder';
        else if (/\.(png|jpe?g|svg|webp)$/i.test(p) && st.size < 2e6) { out[p] = iconDataUrl(p); continue; }
        else if (st.mode & 0o111) name = path.basename(p).toLowerCase();
        else name = 'text-x-generic';
      } catch { continue; }
    }
    const file = findIconFile(name);
    if (file) out[p] = iconDataUrl(file);
  }
  return out;
}

function launch(file, files = []) {
  if (file.endsWith('.desktop')) {
    if (has('gio')) return spawn('gio', ['launch', file, ...files], { detached: true, stdio: 'ignore' }).unref();
    if (has('gtk-launch')) return spawn('gtk-launch', [path.basename(file, '.desktop'), ...files], { detached: true, stdio: 'ignore' }).unref();
    const d = parseDesktop(file);
    const cmd = (d?.Exec || '').replace(/%[fFuU]/g, files.map((f) => `'${f.replace(/'/g, "'\\''")}'`).join(' ')).replace(/%[a-zA-Z]/g, '');
    return spawn('sh', ['-c', cmd], { detached: true, stdio: 'ignore' }).unref();
  }
  spawn(file, files, { detached: true, stdio: 'ignore', cwd: path.dirname(file) }).unref();
}

// ---------------------------------------------------------------- música (MPRIS via playerctl)
const PLAYER_ICON = { spotify: 'spotify', firefox: 'firefox', chromium: 'chromium', chrome: 'google-chrome', brave: 'brave-browser', vlc: 'vlc', rhythmbox: 'rhythmbox', edge: 'microsoft-edge', opera: 'opera' };
/** Mesmo protocolo do media.ps1: emite objetos por onLine e aceita comandos em .send(). */
function startMedia(onLine) {
  if (!has('playerctl')) { setImmediate(() => onLine({ none: true, error: 'Instale o playerctl para ver a música tocando' })); return { send() {}, kill() {} }; }
  let lastKey = '', stopped = false;
  const FMT = '{{status}}\u001f{{playerName}}\u001f{{title}}\u001f{{artist}}\u001f{{album}}\u001f{{position}}\u001f{{mpris:length}}\u001f{{mpris:artUrl}}';
  async function artB64(url) {
    if (!url) return null;
    try {
      if (url.startsWith('file://')) return fs.readFileSync(decodeURIComponent(url.slice(7))).toString('base64');
      if (/^https?:/.test(url)) { const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); return Buffer.from(await r.arrayBuffer()).toString('base64'); }
    } catch { /* sem capa */ }
    return null;
  }
  async function tick() {
    if (stopped) return;
    const out = await run('playerctl', ['-a', 'metadata', '--format', FMT], 3000);
    const rows = out.split('\n').filter(Boolean).map((l) => l.split('\u001f'));
    const r = rows.find((x) => x[0] === 'Playing') || rows.find((x) => x[0] === 'Paused');
    if (!r || !r[2]) { if (lastKey !== 'none') { lastKey = 'none'; onLine({ none: true }); } }
    else {
      const [status, player, title, artist, album, pos, len, art] = r;
      const key = `${player}|${title}|${artist}`;
      const m = { status, app: player, title, artist, album, pos: (+pos || 0) / 1e6, dur: (+len || 0) / 1e6, trackChanged: key !== lastKey };
      if (m.trackChanged) {
        m.art = await artB64(art);
        const base = player.split('.')[0].toLowerCase();
        m.appPath = 'app:' + (PLAYER_ICON[base] || base);
      }
      lastKey = key;
      onLine(m);
    }
    setTimeout(tick, 1000);
  }
  tick();
  const VOL = { volup: ['set-sink-volume', '@DEFAULT_SINK@', '+5%'], voldown: ['set-sink-volume', '@DEFAULT_SINK@', '-5%'], mute: ['set-sink-mute', '@DEFAULT_SINK@', 'toggle'] };
  const CMD = { toggle: 'play-pause', play: 'play', pause: 'pause', next: 'next', prev: 'previous' };
  return {
    send(cmd) {
      if (CMD[cmd]) run('playerctl', [CMD[cmd]]);
      else if (VOL[cmd] && has('pactl')) run('pactl', VOL[cmd]);
    },
    kill() { stopped = true; },
  };
}

// ---------------------------------------------------------------- bluetooth (bluetoothctl)
const toColon = (a) => a.replace(/(..)(?!$)/g, '$1:').toUpperCase();
async function bt(action, arg) {
  if (!has('bluetoothctl')) throw new Error('Instale o bluez (bluetoothctl) para usar o Bluetooth');
  if (action === 'radio') { await run('bluetoothctl', ['power', arg === 'On' ? 'on' : 'off']); return { ok: true }; }
  if (action === 'connect' || action === 'disconnect') {
    const out = await run('bluetoothctl', [action, toColon(arg)], 20000);
    return { ok: /successful|Connected: yes|Successful disconnected/i.test(out), detail: out.trim().split('\n').pop() };
  }
  const show = await run('bluetoothctl', ['show']);
  const radio = /Powered:\s*yes/i.test(show) ? 'On' : show ? 'Off' : 'Off';
  let list = await run('bluetoothctl', ['devices', 'Paired']);
  if (!/Device/.test(list)) list = await run('bluetoothctl', ['paired-devices']);
  const devices = [];
  for (const line of list.split('\n')) {
    const m = line.match(/^Device ([0-9A-F:]{17}) (.+)$/i);
    if (!m) continue;
    const info = await run('bluetoothctl', ['info', m[1]], 4000);
    devices.push({ name: (info.match(/\n\s*Alias:\s*(.+)/) || [])[1] || m[2], address: m[1].replace(/:/g, ''), connected: /Connected:\s*yes/i.test(info) });
  }
  return { radio, devices };
}

// ---------------------------------------------------------------- notificações (D-Bus)
/** Escuta org.freedesktop.Notifications.Notify; mesmo formato do notif.ps1. */
function startNotif(onNote) {
  if (!has('dbus-monitor')) return { kill() {} };
  const p = spawn('dbus-monitor', ['--session', "interface='org.freedesktop.Notifications',member='Notify'"]);
  let cur = null;
  const flush = () => {
    if (cur && cur.strings.length >= 4) {
      const [app, , title, body] = cur.strings; // app_name, app_icon, summary, body
      if (!/jarvis/i.test(app)) onNote({ app, aumid: app, title, body, logo: iconDataUrl(findIconFile(cur.strings[1] || app.toLowerCase())) });
    }
    cur = null;
  };
  readline.createInterface({ input: p.stdout }).on('line', (line) => {
    if (/^method call .*member=Notify/.test(line)) { flush(); cur = { strings: [] }; return; }
    if (!cur) return;
    const m = line.match(/^\s+string "(.*)"$/);
    if (m && cur.strings.length < 4) cur.strings.push(m[1].replace(/\\"/g, '"'));
    if (/^\s+array \[/.test(line) && cur.strings.length >= 4) flush();
  });
  p.on('error', () => {});
  return p;
}

// ---------------------------------------------------------------- chamadas (Teams fora do Jarvis)
async function micInUse() {
  if (!has('pactl')) return false;
  const out = await run('pactl', ['list', 'short', 'source-outputs'], 3000);
  return out.trim().length > 0;
}
async function teamsWindowTitle() {
  if (!has('xdotool')) return '';
  const ids = (await run('xdotool', ['search', '--name', 'Teams'], 3000)).split('\n').filter(Boolean);
  for (const id of ids) { const t = (await run('xdotool', ['getwindowname', id], 2000)).trim(); if (t) return t; }
  return '';
}
async function callKey(action) {
  if (!has('xdotool')) throw new Error('Instale o xdotool para controlar o Teams fora do Jarvis');
  const ids = (await run('xdotool', ['search', '--name', 'Teams'], 3000)).split('\n').filter(Boolean);
  if (!ids.length) throw new Error('Janela do Teams não encontrada');
  const KEY = { mute: 'ctrl+shift+m', video: 'ctrl+shift+o', share: 'ctrl+shift+e', leave: 'ctrl+shift+h', focus: null };
  await run('xdotool', ['windowactivate', '--sync', ids[0]]);
  if (KEY[action]) await run('xdotool', ['key', KEY[action]]);
  return { ok: true };
}

// ---------------------------------------------------------------- sobre a máquina
async function sysinfo(part) {
  if (part === 'slow') {
    const disks = [];
    try {
      const j = JSON.parse(await run('lsblk', ['-J', '-b', '-d', '-o', 'NAME,MODEL,SIZE,ROTA,TRAN,TYPE']));
      for (const d of j.blockdevices || []) {
        if (d.type !== 'disk' || /^(loop|zram|ram)/.test(d.name)) continue;
        disks.push({ name: (d.model || d.name).trim(), type: d.rota === true || d.rota === '1' ? 'HDD' : 'SSD', bus: (d.tran || '').toUpperCase(), sizeGB: GB(+d.size), health: null });
      }
    } catch { /* sem lsblk */ }
    const bat = batteryPath();
    let batteryHealth = null;
    if (bat) {
      const full = +(read(`${bat}/energy_full`) || read(`${bat}/charge_full`) || 0);
      const design = +(read(`${bat}/energy_full_design`) || read(`${bat}/charge_full_design`) || 0);
      const isEnergy = !!read(`${bat}/energy_full`);
      const volt = +(read(`${bat}/voltage_min_design`) || 0) / 1e6 || 11.1;
      const toMWh = (v) => Math.round(isEnergy ? v / 1000 : (v / 1000) * volt);
      if (design) batteryHealth = { designmWh: toMWh(design), fullmWh: toMWh(full), cycles: +(read(`${bat}/cycle_count`) || 0) || null, chemistry: read(`${bat}/technology`), maker: read(`${bat}/manufacturer`), id: read(`${bat}/model_name`), health: Math.round((100 * full) / design) };
    }
    return { disks, batteryHealth, bitlocker: null, lastUpdate: null };
  }

  const osr = Object.fromEntries((read('/etc/os-release') || '').split('\n').map((l) => l.split('=')).filter((x) => x.length === 2).map(([k, v]) => [k, v.replace(/^"|"$/g, '')]));
  const dmi = (k) => { const v = read(`/sys/class/dmi/id/${k}`); return v && !/to be filled|default string|not specified|^none$/i.test(v) ? v : null; };
  const chassis = +(dmi('chassis_type') || 0);
  const cpus = os.cpus();
  const cpuinfo = read('/proc/cpuinfo') || '';
  const cores = new Set(cpuinfo.split('\n\n').map((b) => (b.match(/physical id\s*:\s*(\d+)/) || [])[1] + '-' + (b.match(/core id\s*:\s*(\d+)/) || [])[1])).size;
  const maxMHz = Math.round(+(read('/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq') || 0) / 1000) || cpus[0]?.speed;

  const gpus = (await run('lspci', [], 4000)).split('\n').filter((l) => /VGA|3D controller|Display controller/.test(l))
    .map((l) => ({ name: l.replace(/^.*?: /, '').replace(/\(rev .*\)$/, '').trim(), driver: null, driverDate: null, vramGB: null, resolution: null, refresh: null }));

  const volumes = [];
  for (const line of (await run('df', ['-kPT'])).split('\n').slice(1)) {
    const c = line.trim().split(/\s+/);
    if (c.length < 7 || !/^\/dev\//.test(c[0]) || !/^\/($|home|mnt\/(?!wsl)|media\/|run\/media\/|data|srv)/.test(c[6]) || +c[2] < 1048576) continue;
    volumes.push({ letter: c[6], label: path.basename(c[0]), fs: c[1], sizeGB: GB(+c[2] * 1024), freeGB: GB(+c[4] * 1024) });
  }
  volumes.sort((a, b) => (a.letter === '/' ? -1 : b.letter === '/' ? 1 : 0));

  let ssid = null, signal = null;
  if (has('nmcli')) {
    const w = (await run('nmcli', ['-t', '-f', 'ACTIVE,SSID,SIGNAL', 'dev', 'wifi'])).split('\n').find((l) => l.startsWith('yes:'));
    if (w) { const [, s, sig] = w.split(':'); ssid = s; signal = sig + '%'; }
  }
  const routes = read('/proc/net/route') || '';
  const gw = {};
  routes.split('\n').slice(1).forEach((l) => { const c = l.split('\t'); if (c[1] === '00000000' && c[2]) gw[c[0]] = c[2].match(/../g).reverse().map((h) => parseInt(h, 16)).join('.'); });
  const dns = (read('/etc/resolv.conf') || '').split('\n').filter((l) => l.startsWith('nameserver')).map((l) => l.split(/\s+/)[1]);
  const adapters = Object.entries(os.networkInterfaces()).filter(([n]) => n !== 'lo').map(([name, addrs]) => {
    const v4 = addrs.find((a) => a.family === 'IPv4' || a.family === 4);
    const speed = +(read(`/sys/class/net/${name}/speed`) || 0);
    return {
      name, desc: name, mac: (addrs[0]?.mac || '').toUpperCase().replace(/:/g, '-'),
      speed: speed > 0 ? (speed >= 1000 ? `${speed / 1000} Gbps` : `${speed} Mbps`) : null,
      ipv4: v4?.address || null, gateway: gw[name] || null, dns,
      virtual: /^(docker|veth|br-|virbr|vmnet|vboxnet|tun|tap|wg)/.test(name), wifi: fs.existsSync(`/sys/class/net/${name}/wireless`),
    };
  }).filter((a) => a.ipv4);

  const bat = batteryPath();
  const battery = bat ? {
    name: read(`${bat}/model_name`) || 'Bateria', charge: +(read(`${bat}/capacity`) || 0),
    status: { Discharging: 'Descarregando', Charging: 'Carregando', Full: 'Carregada', 'Not charging': 'Na tomada' }[read(`${bat}/status`)] || null, minutesLeft: null,
  } : null;

  const temps = [];
  try {
    for (const z of fs.readdirSync('/sys/class/thermal').filter((d) => d.startsWith('thermal_zone'))) {
      const t = +(read(`/sys/class/thermal/${z}/temp`) || 0);
      if (t > 0) temps.push({ zone: read(`/sys/class/thermal/${z}/type`) || z, celsius: Math.round(t / 100) / 10 });
    }
  } catch { /* sem sensores */ }

  const top = (await run('ps', ['-eo', 'comm,rss', '--sort=-rss', '--no-headers'])).split('\n').filter(Boolean).slice(0, 8)
    .map((l) => { const m = l.trim().match(/^(.*?)\s+(\d+)$/); return m ? { name: m[1], memMB: Math.round(+m[2] / 1024) } : null; }).filter(Boolean);

  const memTotal = +((read('/proc/meminfo') || '').match(/MemTotal:\s*(\d+)/) || [])[1] * 1024 || os.totalmem();
  const bootAt = new Date(Date.now() - os.uptime() * 1000);
  const d2 = (d) => d.toLocaleDateString('pt-BR');
  const inst = (() => { try { return d2(fs.statSync('/var/log/installer').birthtime); } catch { try { return d2(fs.statSync('/lost+found').birthtime); } catch { return null; } } })();

  return {
    platform: 'linux',
    isAdmin: process.getuid?.() === 0,
    device: {
      name: os.hostname(), user: os.userInfo().username, maker: dmi('sys_vendor') || '', model: dmi('product_name') || dmi('board_name') || 'PC',
      family: dmi('product_family'), serial: dmi('product_serial'), uuid: dmi('product_uuid'),
      type: [8, 9, 10, 14, 31, 32].includes(chassis) ? 'Notebook' : chassis ? 'Desktop' : 'PC', domain: null,
    },
    os: {
      name: osr.NAME || 'Linux', version: osr.VERSION || osr.VERSION_ID || '', build: os.release(), arch: { x64: '64 bits', arm64: 'ARM 64 bits', ia32: '32 bits' }[os.arch()] || os.arch(),
      installed: inst, lastBoot: `${d2(bootAt)} ${bootAt.toTimeString().slice(0, 5)}`,
      locale: (process.env.LANG || '').split('.')[0], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    cpu: { name: (cpus[0]?.model || '').trim(), cores: cores || cpus.length, threads: cpus.length, maxMHz, socket: null, virtualization: /\b(vmx|svm)\b/.test(cpuinfo) },
    memory: { totalGB: GB(memTotal), type: null, slotsUsed: null, modules: [] },
    gpus, volumes,
    network: { ssid, signal, adapters },
    battery,
    board: { maker: dmi('board_vendor'), product: dmi('board_name'), bios: [dmi('bios_vendor'), dmi('bios_version')].filter(Boolean).join(' ') || null, biosDate: dmi('bios_date') },
    security: { tpm: fs.existsSync('/sys/class/tpm/tpm0') || null, tpmReady: null, secureBoot: secureBoot(), antivirus: [] },
    temps, topProcesses: top,
  };
}
function batteryPath() {
  try { const b = fs.readdirSync('/sys/class/power_supply').find((d) => /^BAT/i.test(d)); return b ? `/sys/class/power_supply/${b}` : null; } catch { return null; }
}
function secureBoot() {
  try {
    const f = fs.readdirSync('/sys/firmware/efi/efivars').find((x) => x.startsWith('SecureBoot-'));
    if (!f) return fs.existsSync('/sys/firmware/efi') ? null : false;
    const b = fs.readFileSync(`/sys/firmware/efi/efivars/${f}`);
    return b[b.length - 1] === 1;
  } catch { return null; }
}

// ---------------------------------------------------------------- iniciar com o sistema, bloquear tela
function setAutostart(on, exe, args = []) {
  const dir = path.join(os.homedir(), '.config/autostart');
  const file = path.join(dir, 'jarvis.desktop');
  if (!on) { fs.rmSync(file, { force: true }); return; }
  fs.mkdirSync(dir, { recursive: true });
  const target = process.env.APPIMAGE || exe;
  fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=Jarvis\nExec="${target}" ${args.join(' ')}\nX-GNOME-Autostart-enabled=true\nTerminal=false\n`);
}
function lock() {
  if (has('loginctl')) return spawn('loginctl', ['lock-session'], { detached: true, stdio: 'ignore' }).unref();
  if (has('xdg-screensaver')) spawn('xdg-screensaver', ['lock'], { detached: true, stdio: 'ignore' }).unref();
}

/** Temperaturas pelos sensores do kernel (hwmon), no mesmo formato do temps.ps1. */
function temps() {
  const out = { source: 'hwmon', sensors: [] };
  const base = '/sys/class/hwmon';
  let dirs = [];
  try { dirs = fs.readdirSync(base); } catch { return out; }
  const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
  for (const d of dirs) {
    const dir = path.join(base, d), chip = read(path.join(dir, 'name'));
    const group = /coretemp|k10temp|zenpower|cpu/.test(chip) ? 'cpu' : /amdgpu|nouveau|radeon|nvidia|i915|xe/.test(chip) ? 'gpu'
      : /nvme|drivetemp/.test(chip) ? 'disk' : 'board';
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /^temp\d+_input$/.test(f)); } catch { continue; }
    for (const f of files) {
      const c = +read(path.join(dir, f)) / 1000;
      if (!(c > 0 && c < 150)) continue;
      const label = read(path.join(dir, f.replace('_input', '_label')));
      const name = group === 'cpu' ? (label || 'Processador').replace(/^Package id \d+$/, 'Processador').replace(/^Tctl$|^Tdie$/, 'Processador')
        : group === 'gpu' ? 'Placa de vídeo' : group === 'disk' ? `SSD${label && !/Composite/i.test(label) ? ' ' + label : ''}` : (label || (chip === 'acpitz' ? 'Sensor da placa' : chip));
      out.sensors.push({ name, group, c: Math.round(c * 10) / 10 });
    }
  }
  return out;
}

module.exports = { temps, scanShortcuts, getIcons, launch, startMedia, bt, startNotif, micInUse, teamsWindowTitle, callKey, sysinfo, setAutostart, lock, has, parseDesktop };
