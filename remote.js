// "Conectar": abre o programa de acesso remoto já com o ID digitado.
// Nenhuma senha passa por aqui: quem pede é o próprio programa.
const fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process');
const WIN = process.platform === 'win32';
const PF = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')].filter(Boolean);

// args: como o programa recebe o ID. Sem args, ele não aceita: o ID vai para a área de transferência.
const APPS = {
  anydesk: { name: 'AnyDesk', exe: 'AnyDesk/AnyDesk.exe', proto: 'anydesk', bin: 'anydesk', site: 'https://anydesk.com/pt/downloads', hint: 'ID ou apelido, ex.: 123 456 789', ok: /^(\d{6,12}|[\w.-]+@[\w.-]+)$/, args: (id) => [id] },
  teamviewer: { name: 'TeamViewer', exe: 'TeamViewer/TeamViewer.exe', proto: 'teamviewer10', bin: 'teamviewer', site: 'https://www.teamviewer.com/pt-br/download/', hint: 'ID do parceiro, ex.: 123 456 789', ok: /^\d{8,12}$/, args: WIN ? (id) => ['-i', id] : null },
  rustdesk: { name: 'RustDesk', exe: 'RustDesk/rustdesk.exe', proto: 'rustdesk', bin: 'rustdesk', site: 'https://rustdesk.com/', hint: 'ID, ex.: 123 456 789', ok: /^\w[\w.@:/=-]*$/, args: (id) => ['--connect', id] },
  rdp: { name: 'Área de Trabalho Remota', exe: WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'mstsc.exe') : '', bin: 'remmina', site: 'https://remmina.org/', hint: 'IP ou nome do computador, ex.: 192.168.0.10', ok: /^[a-z0-9][\w.-]*(:\d{1,5})?$/i, args: (id) => (WIN ? ['/v:' + id] : ['-c', 'rdp://' + id]) },
  ultraviewer: { name: 'UltraViewer', exe: 'UltraViewer/UltraViewer_Desktop.exe', site: 'https://www.ultraviewer.net/', hint: 'ID, ex.: 12 345 678', ok: /^\d{6,12}$/ },
  supremo: { name: 'Supremo', exe: 'Supremo/Supremo.exe', site: 'https://www.supremocontrol.com/', hint: 'ID, ex.: 123 456 789', ok: /^\d{6,12}$/ },
  hoptodesk: { name: 'HopToDesk', exe: 'HopToDesk/HopToDesk.exe', proto: 'hoptodesk', bin: 'hoptodesk', site: 'https://www.hoptodesk.com/', hint: 'ID, ex.: 123 456 789', ok: /^\w[\w.@-]*$/ },
  chrome: { name: 'Chrome Remote Desktop', web: 'https://remotedesktop.google.com/support', site: 'https://remotedesktop.google.com/', hint: 'Código de 12 números', ok: /^\d{12}$/ },
};
const real = (p) => { try { return fs.statSync(p).isFile() ? p : ''; } catch { return ''; } };
const regExe = (proto) => new Promise((res) => execFile('reg', ['query', `HKCR\\${proto}\\shell\\open\\command`, '/ve'], { windowsHide: true }, (_e, out) => res(real((String(out || '').match(/REG_SZ\s+"?([^"\r\n]+?\.exe)/i) || [])[1] || ''))));
async function find(a) {
  if (!WIN) { for (const d of (process.env.PATH || '').split(':').concat('/usr/bin', '/usr/local/bin')) { const p = a.bin && real(path.join(d, a.bin)); if (p) return p; } return ''; }
  if (!a.exe) return '';
  if (path.isAbsolute(a.exe)) return real(a.exe);
  for (const d of PF) { const p = real(path.join(d, a.exe)); if (p) return p; }
  return a.proto ? regExe(a.proto) : '';
}
async function list() {
  return Promise.all(Object.entries(APPS).map(async ([id, a]) => ({ id, name: a.name, hint: a.hint, site: a.site, web: a.web || '', path: a.web ? '' : await find(a), direct: !!a.args })));
}
/** IDs costumam vir colados com espaços: "123 456 789". */
function clean(app, raw) {
  const a = APPS[app]; if (!a) throw new Error('Escolha o programa de acesso remoto.');
  const id = String(raw || '').replace(/[\s\u00a0\u200b-\u200f]+/g, '');
  if (!id) throw new Error('Digite o ID do computador.');
  if (id.length > 120 || !a.ok.test(id)) throw new Error(`Esse endereço não serve para ${a.name}. Use: ${a.hint}.`);
  return id;
}
/** Abre o programa. copy=true: ele não recebe o ID sozinho, então quem chamou copia. */
async function connect(app, raw) {
  const id = clean(app, raw), a = APPS[app];
  if (a.web) return { id, copy: true, web: a.web };
  const exe = await find(a); if (!exe) throw new Error(`O ${a.name} não está instalado neste PC.`);
  await new Promise((res, rej) => {
    const p = spawn(exe, a.args ? a.args(id) : [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) });
    p.once('spawn', () => { p.unref(); res(); }); p.once('error', () => rej(new Error(`O ${a.name} não abriu.`)));
  });
  return { id, copy: !a.args };
}
module.exports = { APPS, list, connect, clean };
