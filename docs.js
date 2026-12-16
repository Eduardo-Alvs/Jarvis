// Documentos e projetos abertos dentro do Jarvis (jarvisdoc://<id>/caminho) e leitura do texto deles.
// Tudo é local: a página só enxerga o arquivo ou a pasta que a pessoa abriu.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { Readable } = require('stream');

const SCHEME = 'jarvisdoc';
const MIME = {
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', map: 'application/json', wasm: 'application/wasm', xml: 'text/xml',
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/mp4', m4v: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', opus: 'audio/ogg',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
};
const NATIVE = new Set(['html', 'htm', 'pdf', 'mp4', 'webm', 'mov', 'm4v', 'mp3', 'wav', 'ogg', 'm4a', 'flac', 'opus', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico', 'svg']);
const ASSETS = new Set(['css', 'js', 'mjs', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'ico', 'svg', 'woff', 'woff2', 'ttf', 'otf', 'mp4', 'webm', 'mp3', 'wav', 'ogg', 'm4a', 'json', 'wasm']);
const OFFICE = new Set(['docx', 'xlsx', 'pptx']);
const ext = (p) => path.extname(p).slice(1).toLowerCase();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { try { return String.fromCodePoint(parseInt(n, x ? 16 : 10)); } catch { return ''; } }).replace(/&amp;/g, '&');

// ---------------------------------------------------------------- o que está aberto
let list = [], save = () => {};
function init(initial, onSave) { list = (initial || []).filter((d) => d?.id && d.path); save = onSave; }
function open(p) {
  if (/^file:/i.test(p)) p = require('url').fileURLToPath(p); else if (/^~(?=[\\/]|$)/.test(p)) p = path.join(require('os').homedir(), p.slice(1));
  const full = fs.realpathSync(path.resolve(p)), dir = fs.statSync(full).isDirectory();
  let d = list.find((x) => x.path === full);
  if (!d) d = { id: crypto.randomBytes(8).toString('hex'), path: full };
  list = [d, ...list.filter((x) => x !== d)].slice(0, 60); save(list);
  const native = !dir && NATIVE.has(ext(full));
  return { path: full, name: path.basename(full) || full, dir, url: `${SCHEME}://${d.id}/${dir ? '?ver' : encodeURIComponent(path.basename(full)) + (native ? '' : '?ver')}` };
}
/** Endereço da aba -> arquivo no disco (null se não for de algo aberto pela pessoa). */
function fileOf(url) {
  let u; try { u = new URL(url); } catch { return null; }
  const d = u.protocol === SCHEME + ':' && list.find((x) => x.id === u.hostname); if (!d) return null;
  let rel; try { rel = decodeURIComponent(u.pathname).replace(/^\/+/, ''); } catch { return null; }
  let st; try { st = fs.statSync(d.path); } catch { return { missing: d.path }; }
  const root = st.isDirectory() ? d.path : path.dirname(d.path);
  let full; try { full = fs.realpathSync(path.join(root, rel)); } catch { return { missing: path.join(root, rel) }; }
  const inside = full === root || full.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
  if (!inside) return null;
  // arquivo solto: só ele, e o que uma página precisa para aparecer (estilo, imagens, fontes)
  if (!st.isDirectory() && full !== d.path && !(/^html?$/.test(ext(d.path)) && ASSETS.has(ext(full)))) return null;
  return { full, root, id: d.id, folder: st.isDirectory(), view: u.searchParams.has('ver') };
}

// ---------------------------------------------------------------- páginas
const CSS = `:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#000;color:#ededf0;font:14px/1.6 "Segoe UI",system-ui,sans-serif}
main{max-width:980px;margin:0 auto;padding:28px 28px 60px}main.wide{max-width:none}a{color:#a9c7ff;text-decoration:none}a:hover{text-decoration:underline}h1{font-size:20px;margin:0 0 4px}h1,h2,h3{line-height:1.3}
.p{color:#8d8d96;font-size:12.5px;margin-bottom:18px;word-break:break-all}.bt{display:inline-block;background:#1e1e22;border-radius:9px;padding:6px 13px;color:#ededf0;margin:0 8px 16px 0}
.ls{border:1px solid #1e1e22;border-radius:12px;overflow:hidden;margin-bottom:28px}.ls a{display:flex;gap:12px;padding:8px 14px;color:#ededf0}.ls a+a{border-top:1px solid #17171a}.ls a:hover{background:#111114;text-decoration:none}.ls i{font-style:normal;color:#6b6b74;width:14px}.ls span{flex:1}.ls small{color:#6b6b74}
pre,code{font-family:"Cascadia Code",Consolas,monospace;font-size:12.5px}pre{background:#0c0c0e;border-radius:12px;padding:14px;overflow:auto;line-height:1.55}code{background:#17171a;padding:1px 5px;border-radius:5px}pre code{background:none;padding:0}
.src{display:grid;grid-template-columns:auto 1fr}.src .n{color:#55555e;text-align:right;padding-right:16px;user-select:none;white-space:pre}.src .c{white-space:pre;overflow-x:auto}
table{border-collapse:collapse;font-size:13px;margin:8px 0 22px}td,th{border:1px solid #232328;padding:5px 10px;text-align:left;vertical-align:top}th{background:#111114}.sh{overflow:auto}img{max-width:100%}
.doc{background:#fbfbfa;color:#1c1c1e;border-radius:6px;padding:56px 64px;font:15px/1.65 Cambria,Georgia,serif}.doc td,.doc th{border-color:#c9c9c9}.doc p{margin:0 0 10px;min-height:1em}.doc li{margin-left:22px}.sl{border:1px solid #1e1e22;border-radius:12px;padding:18px 22px;margin-bottom:12px}.sl small{color:#6b6b74}hr{border:0;border-top:1px solid #232328}`;
const html = (title, body, wide) => new Response(`<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style><body><main${wide ? ' class="wide"' : ''}>${body}</main></body></html>`,
  { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:", 'cache-control': 'no-store' } });
const fmtSize = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB');
function decode(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); } }
const isBinary = (buf) => buf.subarray(0, 4000).includes(0);

function markdown(src) {
  const inline = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (m, a, u) => (/^https?:/i.test(u) ? a : `<img alt="${a}" src="${u}">`))
    .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (m, t2, u) => (/^(https?:|#)/i.test(u) ? `<a href="${u}">${t2}</a>` : /^[a-z][\w+.-]*:/i.test(u) ? t2 : `<a href="${u.split('#')[0]}?ver">${t2}</a>`))
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\W)\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
  const out = [], L = src.replace(/\r/g, '').split('\n');
  for (let i = 0; i < L.length; i++) {
    let m; const l = L[i];
    if ((m = l.match(/^\s*(```|~~~)/))) { const b = []; while (++i < L.length && !L[i].trim().startsWith(m[1])) b.push(L[i]); out.push(`<pre><code>${esc(b.join('\n'))}</code></pre>`); }
    else if ((m = l.match(/^(#{1,6})\s+(.*)/))) out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) out.push('<hr>');
    else if (/\|/.test(l) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(L[i + 1] || '')) {
      const row = (r, t) => `<tr>${r.trim().replace(/^\||\|$/g, '').split('|').map((c) => `<${t}>${inline(c.trim())}</${t}>`).join('')}</tr>`, b = [row(l, 'th')]; i++;
      while (/\|/.test(L[i + 1] || '')) b.push(row(L[++i], 'td'));
      out.push(`<div class="sh"><table>${b.join('')}</table></div>`);
    } else if ((m = l.match(/^\s*([-*+]|\d+\.)\s+(.*)/))) { const b = [m[2]], t = /\d/.test(m[1]) ? 'ol' : 'ul'; while ((m = (L[i + 1] || '').match(/^\s*([-*+]|\d+\.)\s+(.*)/))) { b.push(m[2]); i++; } out.push(`<${t}>${b.map((x) => `<li>${inline(x)}</li>`).join('')}</${t}>`); }
    else if (l.trim()) { const b = [l.replace(/^\s*>\s?/, '')]; while ((L[i + 1] || '').trim() && !/^(#{1,6}\s|\s*```|\s*([-*+]|\d+\.)\s)/.test(L[i + 1])) b.push(L[++i].replace(/^\s*>\s?/, '')); out.push(`<p>${inline(b.join(' '))}</p>`); }
  }
  return out.join('\n');
}
function table(rows) { return `<div class="sh"><table>${rows.slice(0, 2000).map((r, i) => `<tr>${r.slice(0, 80).map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join('')}</tr>`).join('')}</table></div>${rows.length > 2000 ? '<p class="p">Mostrando as primeiras 2.000 linhas.</p>' : ''}`; }
function csv(text) {
  const first = text.slice(0, text.indexOf('\n') + 1 || undefined), sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0], rows = [[]];
  let cur = '', q = false;
  for (let i = 0; i < text.length && rows.length < 2002; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { rows.at(-1).push(cur); cur = ''; } else if (c === '\n') { rows.at(-1).push(cur.replace(/\r$/, '')); cur = ''; rows.push([]); } else cur += c;
  }
  rows.at(-1).push(cur);
  return rows.filter((r) => r.length > 1 || r[0]);
}
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.venv', 'venv', '__pycache__', 'vendor', 'target', '.cache', 'coverage']);
async function folderPage(f) {
  const rel = path.relative(f.root, f.full).split(path.sep).filter(Boolean);
  const href = (parts) => '/' + parts.map(encodeURIComponent).join('/');
  const items = (await fs.promises.readdir(f.full, { withFileTypes: true })).map((e) => ({ name: e.name, dir: e.isDirectory() })).sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name, 'pt-BR', { numeric: true })).slice(0, 1500);
  await Promise.all(items.filter((x) => !x.dir).map(async (x) => { x.size = await fs.promises.stat(path.join(f.full, x.name)).then((s) => fmtSize(s.size), () => ''); }));
  const index = items.find((x) => /^index\.html?$/i.test(x.name)), readme = items.find((x) => /^readme(\.md|\.txt)?$/i.test(x.name));
  const crumbs = [`<a href="/?ver">${esc(path.basename(f.root))}</a>`, ...rel.map((r, i) => `<a href="${href(rel.slice(0, i + 1))}?ver">${esc(r)}</a>`)].join(' / ');
  let rd = '';
  if (readme) { const t = decode(await fs.promises.readFile(path.join(f.full, readme.name))).slice(0, 300000); rd = /md$/i.test(readme.name) ? markdown(t) : `<pre>${esc(t)}</pre>`; }
  return html(path.basename(f.full), `<h1>${crumbs}</h1><div class="p">${esc(f.full)}</div>${index ? `<a class="bt" href="${href([...rel, index.name])}">Ver a página (${esc(index.name)})</a>` : ''}
    <div class="ls">${rel.length ? `<a href="${href(rel.slice(0, -1))}?ver"><i>↑</i><span>Voltar</span></a>` : ''}${items.map((x) => `<a href="${href([...rel, x.name])}${x.dir || !NATIVE.has(ext(x.name)) ? '?ver' : ''}"><i>${x.dir ? '▸' : ''}</i><span>${esc(x.name)}</span><small>${x.size || ''}</small></a>`).join('') || '<a><span>Pasta vazia</span></a>'}</div>${rd}`);
}
async function filePage(f) {
  const e = ext(f.full), name = path.basename(f.full), st = await fs.promises.stat(f.full);
  const head = `<h1>${esc(name)}</h1><div class="p">${esc(f.full)} · ${fmtSize(st.size)}</div>`;
  if (OFFICE.has(e)) {
    try { return html(name, e === 'docx' ? `<div class="doc">${docx(zip(f.full))}</div>` : head + (e === 'xlsx' ? xlsx(zip(f.full)).map((s) => `<h3>${esc(s.name)}</h3>${table(s.rows)}`).join('') : pptx(zip(f.full)).map((t, i) => `<div class="sl"><small>Slide ${i + 1}</small>${t.map((x) => `<p>${esc(x)}</p>`).join('')}</div>`).join('')), e === 'xlsx'); }
    catch { return html(name, head + '<p>Não consegui ler esse arquivo. Ele pode estar protegido por senha ou danificado.</p><p>Use o botão de seta no canto da barra para abrir no programa padrão.</p>'); }
  }
  if (st.size > 12 * 1048576) return html(name, head + '<p>Esse arquivo é grande demais para mostrar aqui. Use o botão de seta no canto da barra para abrir no programa padrão.</p>');
  const buf = await fs.promises.readFile(f.full);
  if (isBinary(buf)) return html(name, head + '<p>Ainda não mostro esse tipo de arquivo por dentro. Use o botão de seta no canto da barra para abrir no programa padrão.</p>');
  const text = decode(buf);
  if (e === 'md' || e === 'markdown') return html(name, markdown(text));
  if (e === 'csv' || e === 'tsv') return html(name, head + table(csv(text)), true);
  const lines = text.slice(0, 2000000).split('\n');
  return html(name, `${head}<pre class="src"><span class="n">${lines.map((_, i) => i + 1).join('\n')}</span><span class="c">${esc(lines.join('\n'))}</span></pre>`, true);
}
async function handle(req) {
  const f = fileOf(req.url);
  if (!f) return new Response('Não encontrado', { status: 404 });
  if (f.missing) return html('Não encontrado', `<h1>Esse arquivo não está mais aqui</h1><div class="p">${esc(f.missing)}</div><p>Ele foi movido, renomeado ou apagado.</p>`);
  try {
    const st = await fs.promises.stat(f.full);
    if (st.isDirectory()) return await folderPage(f);
    if (f.view) return await filePage(f);
    const headers = { 'content-type': MIME[ext(f.full)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
    if (/^text|json/.test(headers['content-type']) && ext(f.full) !== 'html' && ext(f.full) !== 'htm') headers['content-type'] += '; charset=utf-8';
    const m = (req.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/);
    if (m && (m[1] || m[2]) && st.size) {
      const start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
      if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${st.size}` } });
      return new Response(Readable.toWeb(fs.createReadStream(f.full, { start, end })), { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': String(end - start + 1) } });
    }
    return new Response(st.size ? Readable.toWeb(fs.createReadStream(f.full)) : '', { headers: { ...headers, 'content-length': String(st.size) } });
  } catch (e) { return html('Erro', `<h1>Não consegui abrir</h1><p>${esc(e.code === 'EPERM' || e.code === 'EACCES' ? 'O sistema não deixou ler esse arquivo.' : e.message)}</p>`); }
}

// ---------------------------------------------------------------- Word, Excel e PowerPoint (são zips com XML)
function zip(file) {
  const b = fs.readFileSync(file), files = new Map();
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  for (let n = b.readUInt16LE(e + 10), p = b.readUInt32LE(e + 16); n--;) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new Error('zip');
    const nl = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 46, p + 46 + nl);
    files.set(name, { method: b.readUInt16LE(p + 10), size: b.readUInt32LE(p + 20), at: b.readUInt32LE(p + 42) });
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return {
    names: [...files.keys()],
    text(name) {
      const f = files.get(name); if (!f) return '';
      const s = f.at + 30 + b.readUInt16LE(f.at + 26) + b.readUInt16LE(f.at + 28), raw = b.subarray(s, s + f.size);
      return (f.method ? zlib.inflateRawSync(raw, { maxOutputLength: 200 * 1048576 }) : raw).toString('utf8');
    },
  };
}
function docx(z) {
  const x = z.text('word/document.xml'); if (!x) throw new Error('docx');
  let out = '', p = '', style = '', li = false, bold = false, ital = false, inRun = false;
  for (const m of x.matchAll(/<(\/?)w:([A-Za-z]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, txt] = m;
    if (txt !== undefined) { if (inRun === 't') p += (bold ? '<b>' : '') + (ital ? '<i>' : '') + esc(unxml(txt)) + (ital ? '</i>' : '') + (bold ? '</b>' : ''); continue; }
    const on = !/w:val="(0|false|none)"/.test(attrs);
    if (tag === 'p' && !close) { p = ''; style = ''; li = false; if (self) out += '<p></p>'; }
    else if (tag === 'p') { const h = style.match(/(?:heading|t[ií]?tulo|title)\s*(\d)?/i), t = h ? 'h' + Math.min(6, +(h[1] || 1)) : li ? 'li' : 'p'; out += `<${t}>${p}</${t}>`; p = ''; }
    else if (tag === 'pStyle') style = (attrs.match(/w:val="([^"]*)"/) || [])[1] || '';
    else if (tag === 'numPr' && !close) li = true;
    else if (tag === 'r') { bold = ital = false; }
    else if (tag === 'b' && !close) bold = on; else if (tag === 'i' && !close) ital = on;
    else if (tag === 't') inRun = close || self ? false : 't';
    else if (tag === 'tab' && self && !/w:pos=/.test(attrs)) p += ' &emsp;'; else if (tag === 'br' || tag === 'cr') p += '<br>';
    else if (tag === 'tbl') out += close ? '</table>' : '<table>'; else if (tag === 'tr') out += close ? '</tr>' : '<tr>'; else if (tag === 'tc') out += close ? '</td>' : '<td>';
  }
  return out;
}
function xlsx(z) {
  const runs = (s) => [...s.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => unxml(m[1])).join('');
  const shared = [...z.text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]));
  const st = z.text('xl/styles.xml'), custom = Object.fromEntries([...st.matchAll(/<numFmt\s[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  const dates = [...((st.match(/<cellXfs[\s\S]*?<\/cellXfs>/) || [''])[0]).matchAll(/<xf\s[^>]*numFmtId="(\d+)"/g)].map(([, id]) => (+id >= 14 && +id <= 22) || /[dmy]{2}/i.test((custom[id] || '').replace(/\[[^\]]*\]|"[^"]*"|&quot;.*?&quot;/g, '')));
  const rels = Object.fromEntries([...z.text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s[^>]*>/g)].map(([r]) => [(r.match(/Id="([^"]+)"/) || [])[1], (r.match(/Target="([^"]+)"/) || [])[1]]));
  return [...z.text('xl/workbook.xml').matchAll(/<sheet\s[^>]*>/g)].map(([s]) => {
    const name = unxml((s.match(/name="([^"]*)"/) || [])[1] || ''), t = rels[(s.match(/r:id="([^"]+)"/) || [])[1]] || '', rows = [];
    for (const [, attrs, body] of z.text(t.startsWith('/') ? t.slice(1) : 'xl/' + t).matchAll(/<row\s?([^>]*)>([\s\S]*?)<\/row>/g)) {
      if (rows.length > 5000) break;
      const row = [];
      for (const [, a, c] of body.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const col = [...((a.match(/r="([A-Z]+)/) || [])[1] || 'A')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1, type = (a.match(/t="(\w+)"/) || [])[1], v = unxml((c?.match(/<v>([^<]*)<\/v>/) || [])[1] || '');
        if (col > 200) continue;
        let val = type === 's' ? shared[+v] : type === 'inlineStr' ? runs(c || '') : type === 'b' ? (v === '1' ? 'VERDADEIRO' : 'FALSO') : v;
        if (!type && v !== '' || type === 'n') val = dates[+((a.match(/\bs="(\d+)"/) || [])[1])] ? new Date(Math.round((+v - 25569) * 86400000)).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : Number.isFinite(+v) ? (+v).toLocaleString('pt-BR', { maximumFractionDigits: 6, useGrouping: false }) : v;
        row[col] = val ?? '';
      }
      if (row.length || attrs) rows.push(Array.from(row, (c) => c ?? ''));
    }
    while (rows.length && rows.at(-1).every((c) => c === '')) rows.pop();
    const w = Math.max(0, ...rows.map((r) => r.length));
    return { name, rows: rows.map((r) => [...r, ...Array(w - r.length).fill('')]) };
  });
}
function pptx(z) {
  return z.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0])
    .map((n) => [...z.text(n).matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((m) => [...m[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => unxml(t[1])).join('')).filter(Boolean));
}

// ---------------------------------------------------------------- texto puro, para os notebooks
const strip = (h) => unxml(h.replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
async function textOf(file) {
  const e = ext(file), size = (await fs.promises.stat(file)).size;
  if (size > 80 * 1048576) throw new Error('arquivo grande demais');
  if (e === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(await fs.promises.readFile(file))), { mergePages: false });
    const t = text.map((p, i) => `[página ${i + 1}]\n${p}`).join('\n\n');
    if (text.join('').trim().length < 20) throw new Error('esse PDF é só imagem (escaneado), sem texto para ler');
    return t;
  }
  if (e === 'docx') return strip(docx(zip(file)));
  if (e === 'xlsx') return xlsx(zip(file)).map((s) => `[planilha ${s.name}]\n${s.rows.map((r) => r.join(' | ')).join('\n')}`).join('\n\n');
  if (e === 'pptx') return pptx(zip(file)).map((t, i) => `[slide ${i + 1}]\n${t.join('\n')}`).join('\n\n');
  const buf = await fs.promises.readFile(file);
  if (isBinary(buf)) throw new Error('não sei ler esse tipo de arquivo');
  return e === 'html' || e === 'htm' ? strip(decode(buf)) : decode(buf);
}
// senhas e chaves nunca entram num notebook: o texto dele é enviado para a IA
const SECRET = /^\.env|\.(pem|key|pfx|p12|kdbx|keystore|jks)$|^id_(rsa|ed25519|ecdsa)|^(credentials|secrets?)(\.|$)|^\.(npmrc|netrc|git-credentials)$/i;
const TEXTUAL = /\.(md|markdown|txt|csv|tsv|json|ya?ml|toml|ini|xml|html?|css|scss|less|jsx?|mjs|cjs|tsx?|vue|svelte|py|rb|php|java|kt|swift|go|rs|c|cc|cpp|h|hpp|cs|sql|sh|ps1|bat|lua|r|dart|tex|pdf|docx|xlsx|pptx)$/i;
async function filesIn(dir, max = 300) {
  const out = [];
  const walk = async (d) => {
    for (const e of (await fs.promises.readdir(d, { withFileTypes: true }).catch(() => []))) {
      if (out.length >= max) return;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!SKIP.has(e.name) && !e.name.startsWith('.')) await walk(p); }
      else if (e.isFile() && TEXTUAL.test(e.name) && !SECRET.test(e.name) && !/(package-lock|pnpm-lock|\.min\.)/.test(e.name)) { const s = await fs.promises.stat(p).catch(() => null); if (s && s.size < (/\.(pdf|docx|xlsx|pptx)$/i.test(e.name) ? 30 : 0.5) * 1048576) out.push(p); }
    }
  };
  await walk(dir);
  return out;
}
module.exports = { SCHEME, init, open, fileOf, handle, textOf, filesIn, strip, isSecret: (f) => SECRET.test(path.basename(f)) };
