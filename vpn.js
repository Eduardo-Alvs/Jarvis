// VPN dentro do Jarvis, usando o OpenVPN instalado no PC.
// - perfis de clientes: os que já estão na pasta do OpenVPN e os .ovpn importados (guardados criptografados)
// - ocultar o IP: servidores voluntários do VPN Gate (Universidade de Tsukuba), sem conta
// No Windows quem abre o túnel é o serviço do próprio OpenVPN, então não pede administrador a cada conexão.
const fs = require('fs');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const WIN = process.platform === 'win32';
let dir, get, secret, onState, seal, unseal;
const conns = new Map(); // id -> conexão

function init(o) {
  ({ dir, get, secret, onState, seal, unseal } = o);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/\.(run|pw|log)$/.test(f)) fs.rmSync(path.join(dir, f), { force: true }); // sobras de uma queda
}
const PF = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:\\Program Files'].filter(Boolean);
function exe() {
  const list = WIN ? PF.map((p) => path.join(p, 'OpenVPN', 'bin', 'openvpn.exe')) : ['/usr/sbin/openvpn', '/usr/bin/openvpn', '/sbin/openvpn'];
  return list.find((f) => fs.existsSync(f)) || '';
}
const idOf = (p) => crypto.createHash('sha1').update(p.toLowerCase()).digest('hex').slice(0, 12);

// ---------------------------------------------------------------- perfis
function profiles() {
  const out = [], roots = WIN ? [...new Set(PF.map((p) => path.join(p, 'OpenVPN', 'config'))), path.join(process.env.USERPROFILE || '', 'OpenVPN', 'config')] : ['/etc/openvpn/client', '/etc/openvpn'];
  const walk = (d, depth, folder) => {
    let list; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth) walk(p, depth - 1, e.name); } else if (/\.(ovpn|conf)$/i.test(e.name)) out.push({ id: idOf(p), name: e.name.replace(/\.\w+$/, ''), folder, file: p });
    }
  };
  roots.forEach((r) => walk(r, 3, ''));
  for (const f of fs.readdirSync(dir)) { const m = f.match(/^([a-f0-9]{12})\.vpn$/); if (m) { try { out.push({ id: m[1], name: JSON.parse(unseal(fs.readFileSync(path.join(dir, f), 'utf8'))).name, imported: true }); } catch { /* de outro usuário do Windows */ } } }
  const seen = new Set();
  return out.filter((p) => !seen.has(p.id) && seen.add(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
}
const INLINE = ['ca', 'cert', 'key', 'extra-certs', 'tls-auth', 'tls-crypt', 'tls-crypt-v2', 'pkcs12', 'crl-verify'];
const SCRIPTS = /^(up|down|route-up|route-pre-down|ipchange|tls-verify|auth-user-pass-verify|client-connect|client-disconnect|learn-address|plugin|script-security|management\S*|log|log-append|writepid|daemon|cd|chroot|status|config|iproute|up-restart|down-pre)\b/i;
/** Traz os certificados para dentro do perfil e tira o que executaria programas. */
function importFile(file) {
  const base = path.dirname(file), out = [], removed = []; let block = '', creds = null;
  if (fs.statSync(file).size > 2 * 1048576) throw new Error('Esse arquivo não parece um perfil do OpenVPN.');
  for (const raw of fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const l = raw.trim();
    if (block) { out.push(l); if (l === `</${block}>`) block = ''; continue; }
    const tag = l.match(/^<([\w-]+)>$/); if (tag) { block = tag[1]; out.push(l); continue; }
    if (!l || /^[#;]/.test(l)) continue;
    if (SCRIPTS.test(l)) { removed.push(l.split(/\s/)[0]); continue; }
    const m = l.match(/^([\w-]+)\s+(?:"([^"]+)"|(\S+))(?:\s+(\S+))?/), name = m && m[1].toLowerCase(), ref = m && (m[2] || m[3]);
    if (name === 'auth-user-pass' && ref) { try { const [user, pass] = fs.readFileSync(path.resolve(base, ref), 'utf8').split(/\r?\n/); if (user && pass) creds = { user, pass }; } catch { /* pergunta ao conectar */ } out.push('auth-user-pass'); continue; }
    if (INLINE.includes(name) && ref !== '[inline]') {
      let b; try { b = fs.readFileSync(path.resolve(base, ref)); } catch { throw new Error(`Esse perfil precisa do arquivo “${ref}”, que não está na mesma pasta. Coloque os dois juntos e importe de novo.`); }
      out.push(`<${name}>`, name === 'pkcs12' ? b.toString('base64').replace(/(.{64})/g, '$1\n') : b.toString('utf8').trim(), `</${name}>`);
      if (name === 'tls-auth' && m[4]) out.push('key-direction ' + m[4]);
      continue;
    }
    out.push(l);
  }
  if (!out.some((l) => /^remote\s/i.test(l) || l === '<connection>')) throw new Error('Esse arquivo não tem o endereço de um servidor OpenVPN.');
  const id = crypto.randomBytes(6).toString('hex'), name = path.basename(file).replace(/\.\w+$/, '');
  fs.writeFileSync(path.join(dir, id + '.vpn'), seal(JSON.stringify({ name, text: out.join('\n') + '\n' })), { mode: 0o600 });
  if (creds) secret.set(id, creds);
  return { id, name, removed: [...new Set(removed)] };
}
function removeProfile(id) { if (!/^[a-f0-9]{12}$/.test(id)) return; disconnect(id); fs.rmSync(path.join(dir, id + '.vpn'), { force: true }); secret.set(id, null); }

// ---------------------------------------------------------------- VPN Gate (ocultar o IP)
let gate = { at: 0, list: [] };
const PAIS = { JP: 'Japão', KR: 'Coreia do Sul', US: 'Estados Unidos', TH: 'Tailândia', VN: 'Vietnã', RU: 'Rússia', BR: 'Brasil', CA: 'Canadá', GB: 'Reino Unido', DE: 'Alemanha', FR: 'França', PT: 'Portugal', ES: 'Espanha', AR: 'Argentina' };
const regions = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
const paisOf = (c) => { try { return PAIS[c] || regions.of(c) || c; } catch { return c; } };
async function gateList(force) {
  if (!force && gate.list.length && Date.now() - gate.at < 30 * 60000) return gate.list;
  const r = await get('https://www.vpngate.net/api/iphone/', { signal: AbortSignal.timeout(40000) }).catch(() => { throw new Error('Não consegui a lista de servidores gratuitos agora.'); });
  const list = [];
  for (const l of (await r.text()).split(/\r?\n/)) {
    const c = l.split(','); if (c.length < 15 || /^[*#]/.test(l) || !net.isIPv4(c[1]) || !/^[A-Z]{2}$/.test(c[6])) continue;
    list.push({ ip: c[1], ping: +c[3] || 999, mbps: Math.round(c[4] / 1e6), cc: c[6], country: paisOf(c[6]), users: +c[7] || 0, score: +c[2] || 0, b64: c[c.length - 1] });
  }
  if (!list.length) throw new Error('Não consegui a lista de servidores gratuitos agora.');
  gate = { at: Date.now(), list };
  return list;
}
async function countries(force) {
  const by = {};
  for (const s of await gateList(force)) { const x = by[s.cc] ||= { cc: s.cc, name: s.country, servers: 0, mbps: 0 }; x.servers++; x.mbps = Math.max(x.mbps, s.mbps); }
  return Object.values(by).sort((a, b) => b.servers - a.servers);
}
/** O arquivo vem de um desconhecido: aproveita só endereço, cifra e certificados; o resto é nosso. */
function gateConfig(b64) {
  const t = Buffer.from(b64, 'base64').toString('latin1').replace(/\r/g, ''), one = (k, rx) => (t.match(new RegExp(`^${k}\\s+(${rx})\\s*$`, 'mi')) || [])[1];
  const remote = t.match(/^remote\s+(\d{1,3}(?:\.\d{1,3}){3}|[a-z0-9.-]+)\s+(\d{1,5})\s*$/mi), proto = one('proto', 'tcp|udp'), cipher = one('cipher', '[A-Z0-9-]+') || 'AES-128-CBC', auth = one('auth', '[A-Z0-9-]+') || 'SHA1';
  const pem = (tag) => { const m = t.match(new RegExp(`^<${tag}>\\n(-----BEGIN [A-Z ]+-----[A-Za-z0-9+/=\\n]+-----END [A-Z ]+-----\\n*(?:-----BEGIN [A-Z ]+-----[A-Za-z0-9+/=\\n]+-----END [A-Z ]+-----\\n*)*)</${tag}>`, 'm')); return m ? `<${tag}>\n${m[1].trim()}\n</${tag}>` : ''; };
  if (!remote || !proto || !pem('ca')) return '';
  return ['client', 'dev tun', `proto ${proto}`, `remote ${remote[1]} ${remote[2]}`, `cipher ${cipher}`, `data-ciphers AES-256-GCM:AES-128-GCM:${cipher}`, `auth ${auth}`, 'nobind', 'persist-key', 'auth-user-pass', 'resolv-retry 5', 'connect-retry-max 2', 'connect-timeout 12', 'hand-window 25', 'verb 3',
    // tudo passa pelo túnel; IPv6 e DNS de fora ficam bloqueados para o IP real não escapar por eles
    'redirect-gateway def1 ipv6', 'ifconfig-ipv6 fd15:53b6:dead::2/64 fd15:53b6:dead::1', 'block-ipv6', ...(WIN ? ['block-outside-dns'] : []), pem('ca'), pem('cert'), pem('key')].filter(Boolean).join('\n') + '\n';
}
async function hide(cc) {
  if (!exe()) throw new Error('O OpenVPN não está instalado.');
  const list = (await gateList()).filter((s) => !cc || s.cc === cc).map((s) => ({ ...s, text: gateConfig(s.b64) })).filter((s) => s.text)
    .sort((a, b) => (b.mbps / (b.users + 20)) - (a.mbps / (a.users + 20))).slice(0, 6); // rápido e pouco cheio
  if (!list.length) throw new Error('Nenhum servidor livre nesse país agora. Tente outro.');
  await disconnect('gate');
  await start('gate', `IP oculto · ${list[0].country}`, { text: list[0].text, creds: { user: 'vpn', pass: 'vpn' }, queue: list.slice(1), gate: true });
}

// ---------------------------------------------------------------- conexão
const q = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
const b64 = (s) => Buffer.from(String(s)).toString('base64');
function emit() { onState(states()); }
const states = () => [...conns.values()].map(({ id, name, state, ip, server, inB, outB, since, error, need, gate: g }) => ({ id, name, state, ip, server, inB, outB, since, error, need, gate: !!g }));
const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });

async function connect(id) {
  if (!exe()) throw new Error('O OpenVPN não está instalado.');
  const p = profiles().find((x) => x.id === id); if (!p) throw new Error('Esse perfil não existe mais.');
  if (['connecting', 'connected', 'reconnecting'].includes(conns.get(id)?.state)) return;
  const o = { creds: secret.get(id) };
  if (p.imported) o.text = JSON.parse(unseal(fs.readFileSync(path.join(dir, id + '.vpn'), 'utf8'))).text; else o.file = p.file;
  await start(id, p.name, o);
}
async function start(id, name, o) {
  const c = { id, name, ...o, state: 'connecting', error: '', need: null, inB: 0, outB: 0, tail: [], tried: {} };
  conns.set(id, c); emit();
  try {
    c.port = await freePort(); c.pw = crypto.randomBytes(16).toString('hex'); c.log = path.join(dir, id + '.log');
    if (o.text) { c.run = path.join(dir, id + '.run'); fs.writeFileSync(c.run, o.text, { mode: 0o600 }); }
    const file = c.run || o.file;
    const args = ['--config', file, '--log', c.log, '--verb', '3', '--auth-retry', 'interact', '--management', '127.0.0.1', String(c.port), 'stdin', '--management-query-passwords', '--management-hold'];
    let ok = false;
    if (WIN) ok = await viaService(c, path.dirname(file), args);
    if (!ok) await viaAdmin(c, path.dirname(file), args);
    await manage(c);
  } catch (e) { fail(c, e.message); }
}
/** Serviço do OpenVPN: recebe pasta, opções e a senha de controle por um pipe e devolve o processo. */
function viaService(c, cwd, args) {
  return new Promise((res, rej) => {
    const opts = args.map((a) => (/[\s"]/.test(a) ? `"${a}"` : a)).join(' ');
    const s = net.connect('\\\\.\\pipe\\openvpn\\service'); let done = false, buf = Buffer.alloc(0);
    const end = (v, e) => { if (!done) { done = true; clearTimeout(t); if (e) rej(e); else res(v); } };
    const t = setTimeout(() => { s.destroy(); end(false); }, 8000);
    s.on('connect', () => s.write(Buffer.from(`${cwd}\0${opts}\0${c.pw}\n\0`, 'utf16le')));
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]); const msg = buf.toString('utf16le'), code = parseInt(msg, 16);
      if (code === 0) { c.pipe = s; end(true); } else { s.destroy(); if (c.mgmt) return; end(false); } // sem permissão: tenta como administrador
    });
    s.on('error', () => end(false)); s.on('close', () => end(false));
  });
}
function viaAdmin(c, cwd, args) {
  // sem o serviço, o Windows (ou o pkexec no Linux) pede a confirmação de administrador
  c.pwFile = path.join(dir, c.id + '.pw'); fs.writeFileSync(c.pwFile, c.pw + '\n', { mode: 0o600 });
  const a = args.map((x) => (x === 'stdin' ? c.pwFile : x)).concat(['--script-security', '1']);
  return new Promise((res, rej) => {
    if (WIN) {
      const ps = (s) => "'" + String(s).replace(/'/g, "''") + "'";
      execFile('powershell.exe', ['-NoProfile', '-Command', `Start-Process -FilePath ${ps(exe())} -WorkingDirectory ${ps(cwd)} -Verb RunAs -WindowStyle Hidden -ArgumentList ${ps(a.map((x) => (/\s/.test(x) ? `"${x}"` : x)).join(' '))}`], { windowsHide: true }, (e) => (e ? rej(new Error('A permissão de administrador foi recusada.')) : res()));
    } else { const p = spawn('pkexec', [exe(), '--cd', cwd, ...a], { stdio: 'ignore' }); p.on('error', () => rej(new Error('Não consegui pedir permissão de administrador (pkexec).'))); p.on('exit', (code) => { if (code === 126 || code === 127) fail(c, 'A permissão de administrador foi recusada.'); }); res(); }
  });
}
async function manage(c) {
  let s; const until = Date.now() + 15000;
  while (!s) {
    if (c.closing) return cleanup(c);
    s = await new Promise((res) => { const x = net.connect(c.port, '127.0.0.1'); x.once('connect', () => res(x)); x.once('error', () => { x.destroy(); res(null); }); });
    if (!s) { const dead = (() => { try { return /Options error|Use --help|Exiting due to fatal/.test(fs.readFileSync(c.log, 'utf8')); } catch { return false; } })(); if (dead || Date.now() > until) throw new Error(logError(c) || 'O OpenVPN não iniciou.'); await new Promise((r) => setTimeout(r, 250)); }
  }
  c.mgmt = s; let buf = '', logged = false;
  // um comando por vez: o OpenVPN perde comandos que chegam juntos
  const line1 = []; let busy = null;
  const next = () => { clearTimeout(busy); busy = null; if (line1.length && !s.destroyed) { s.write(line1.shift() + '\n'); busy = setTimeout(next, 3000); } };
  const send = (l) => { line1.push(l); if (!busy) next(); }; c.send = send;
  s.on('data', (d) => {
    buf += d.toString('utf8');
    if (!logged && buf.includes('ENTER PASSWORD:')) { buf = buf.split('ENTER PASSWORD:').pop(); logged = true; send(c.pw); send('state on'); send('log on'); send('bytecount 2'); }
    let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); if (/^(SUCCESS|ERROR):/.test(l)) next(); else line(c, l); }
  });
  s.on('error', () => {}); s.on('close', () => { clearTimeout(busy); ended(c); });
}
function line(c, l) {
  let m;
  if (l.startsWith('>HOLD:')) c.send('hold release');
  else if ((m = l.match(/^>STATE:\d+,(\w+),([^,]*),([^,]*),([^,]*)/))) {
    const [, st, info, ip, srv] = m;
    if (st === 'CONNECTED') { Object.assign(c, { state: 'connected', ip, server: srv, since: Date.now(), need: null, error: info === 'SUCCESS' ? '' : 'Conectou, mas alguma rota não foi criada. Pode ser que outra VPN já use a mesma rede.', was: true }); if (c.learn) { secret.set(c.id, c.learn); c.learn = null; } }
    else if (st === 'RECONNECTING') { c.state = c.was ? 'reconnecting' : 'connecting'; c.why = info; }
    else if (st !== 'EXITING' && c.state !== 'reconnecting') c.state = 'connecting';
    emit();
  } else if ((m = l.match(/^>BYTECOUNT:(\d+),(\d+)/))) { c.inB = +m[1]; c.outB = +m[2]; if (c.state === 'connected') emit(); }
  else if ((m = l.match(/^>PASSWORD:Verification Failed: '([^']+)'(?: \['CRV1:([^:]*):([^:]*):([^:]*):(.*)'\])?/))) {
    if (m[2] !== undefined) { c.crv = { state: m[3], user: Buffer.from(m[4], 'base64').toString('utf8'), text: m[5], echo: /E/.test(m[2]) }; return; } // código de verificação
    c.creds = null; c.learn = null; c.badPass = true; secret.set(c.id, null);
  } else if ((m = l.match(/^>PASSWORD:Need '([^']+)' (username\/password|password)(?: SC:(\d),(.*))?/))) {
    const [, realm, kind, sc, scText] = m;
    if (c.crv) c.need = { kind: 'otp', text: c.crv.text, echo: c.crv.echo };
    else if (c.creds?.user !== undefined && kind !== 'password' && !sc) { answer(c, realm, c.creds); return; }
    else if (kind === 'password' && c.creds?.key) { c.send(`password ${q(realm)} ${q(c.creds.key)}`); return; }
    else c.need = { kind: kind === 'password' ? 'key' : 'auth', otp: sc !== undefined ? scText || 'Código' : '', echo: sc === '1', user: c.creds?.user || c.lastUser || '', text: c.badPass ? 'Usuário ou senha recusados. Tente de novo.' : '' };
    c.realm = realm; c.badPass = false; emit();
  } else if ((m = l.match(/^>FATAL:(.*)/))) c.fatal = m[1];
  else if ((m = l.match(/^>LOG:\d+,([A-Z]*),(.*)/))) { c.tail.push(m[2]); if (c.tail.length > 60) c.tail.shift(); }
}
function answer(c, realm, a) { c.send(`username ${q(realm)} ${q(a.user)}`); c.send(`password ${q(realm)} ${q(a.pass)}`); c.need = null; emit(); }
/** Usuário, senha ou código digitados na tela. */
function reply(id, v) {
  const c = conns.get(id); if (!c?.need || !c.send) return;
  const n = c.need, s = (x) => String(x ?? '').replace(/[\r\n\0]/g, '');
  if (n.kind === 'otp') { answer(c, c.realm, { user: c.crv.user, pass: `CRV1::${c.crv.state}::${s(v.otp)}` }); c.crv = null; return; }
  if (n.kind === 'key') { if (v.save) c.learn = { ...(c.creds || {}), key: s(v.pass) }; c.send(`password ${q(c.realm)} ${q(s(v.pass))}`); c.need = null; return emit(); }
  c.lastUser = s(v.user);
  c.creds = { ...(c.creds || {}), user: s(v.user), pass: s(v.pass) };
  if (v.save) c.learn = { ...c.creds };
  if (n.otp) { const cr = c.creds; c.creds = null; return answer(c, c.realm, { user: cr.user, pass: `SCRV1:${b64(cr.pass)}:${b64(s(v.otp))}` }); }
  answer(c, c.realm, c.creds);
}
function explain(t) {
  t = String(t || '');
  if (/all (tap|wintun|tun|ovpn)[^.]*(in use|currently)/i.test(t)) return 'Todos os adaptadores de VPN do Windows estão em uso. Desconecte outra VPN primeiro (inclusive no OpenVPN GUI).';
  if (/no (tap|wintun|tun)|there are no/i.test(t)) return 'O Windows não tem um adaptador de VPN. Reinstale o OpenVPN com o driver.';
  if (/AUTH_FAILED|auth-failure/i.test(t)) return 'Usuário ou senha recusados.';
  if (/RESOLVE: Cannot resolve/i.test(t)) return 'Não achei o endereço do servidor. Confira sua internet.';
  if (/certificate has expired/i.test(t)) return 'O certificado desse perfil venceu. Peça um perfil novo.';
  if (/ca md too weak|unsupported|key too small/i.test(t)) return 'Esse perfil usa uma criptografia antiga que o seu OpenVPN não aceita mais.';
  if (/Cannot open|No such file|fopen/i.test(t)) return 'Falta um arquivo desse perfil (certificado ou chave).';
  if (/Options error: (.*)/i.test(t)) return 'O perfil tem uma opção inválida: ' + t.match(/Options error: (.*)/i)[1].slice(0, 140);
  if (/TLS (key negotiation|handshake) failed|TLS Error|connection-failed|tls-error|timed out|ECONNREFUSED|connect-retry-max/i.test(t)) return 'O servidor da VPN não respondeu.';
  return '';
}
function logError(c) { let t = c.tail?.join('\n') || ''; try { t += fs.readFileSync(c.log, 'utf8').slice(-6000); } catch { /* sem registro */ } return explain(c.fatal) || t.split('\n').reverse().map(explain).find(Boolean) || ''; }
function ended(c) {
  if (conns.get(c.id) !== c) return cleanup(c);
  if (c.closing) { conns.delete(c.id); cleanup(c); return emit(); }
  const err = logError(c) || (c.was ? 'A conexão com a VPN caiu.' : 'O servidor da VPN não respondeu.');
  cleanup(c);
  if (c.queue?.length && !c.was) { const [n, ...rest] = c.queue; return start(c.id, `IP oculto · ${n.country}`, { text: n.text, creds: { user: 'vpn', pass: 'vpn' }, queue: rest, gate: true }); } // servidor fora do ar: tenta o próximo
  Object.assign(c, { state: 'error', error: c.gate && c.was ? 'A VPN caiu: seu IP real está visível de novo.' : err, need: null }); emit();
}
function fail(c, msg) { cleanup(c); if (conns.get(c.id) !== c) return; Object.assign(c, { state: 'error', error: msg, need: null }); emit(); }
function cleanup(c) { c.mgmt?.destroy(); c.pipe?.destroy(); for (const f of [c.run, c.pwFile, c.log]) if (f) fs.rm(f, { force: true, maxRetries: 5, retryDelay: 300 }, () => {}); }
function disconnect(id) {
  const c = conns.get(id); if (!c) return Promise.resolve();
  c.closing = true;
  if (c.state === 'error' || !c.mgmt) { if (c.state === 'error') conns.delete(id); emit(); if (c.state !== 'error') return new Promise((r) => setTimeout(r, 600)).then(() => { if (conns.get(id) === c && !c.mgmt) { conns.delete(id); emit(); } }); return Promise.resolve(); }
  return new Promise((res) => {
    const t = setTimeout(() => { c.mgmt?.destroy(); res(); }, 4000);
    c.mgmt.once('close', () => { clearTimeout(t); res(); }); c.send('signal SIGTERM');
  });
}
const active = () => [...conns.values()].filter((c) => c.state !== 'error').length;
const closeAll = () => Promise.all([...conns.keys()].map(disconnect));
function install() {
  return new Promise((res, rej) => execFile('winget', ['install', '--id', 'OpenVPNTechnologies.OpenVPN', '-e', '--source', 'winget', '--accept-package-agreements', '--accept-source-agreements'], { windowsHide: true, timeout: 600000 },
    () => (exe() ? res(true) : rej(new Error('A instalação não terminou. Você também pode baixar em openvpn.net/community-downloads.')))));
}
module.exports = { init, exe, profiles, importFile, removeProfile, countries, hide, connect, disconnect, reply, states, active, closeAll, install, _gateConfig: gateConfig, _gateList: gateList };
