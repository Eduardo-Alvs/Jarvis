// Compromissos de qualquer agenda pelo link iCal (Google, Outlook, Apple, Teams…), só leitura.
const ICAL = require('ical.js');

const MEET = /https:\/\/(?:teams\.(?:microsoft|live)\.com\/(?:l\/meetup-join|meet)\/[^\s<>"\\]+|meet\.google\.com\/[a-z-]+|[\w.-]*zoom\.us\/[jw]\/[^\s<>"\\]+|[\w.-]*webex\.com\/[^\s<>"\\]+)/i;

function normalizeUrl(u) {
  u = String(u || '').trim().replace(/^webcals?:\/\//i, 'https://');
  if (!/^https:\/\/\S+$/i.test(u)) throw new Error('Cole o link iCal da agenda (começa com https:// ou webcal://).');
  return u;
}
async function download(get, url) {
  const r = await get(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`A agenda respondeu ${r.status}. Confira se o link ainda vale.`);
  const txt = await r.text();
  if (!/BEGIN:VCALENDAR/.test(txt.slice(0, 2000))) throw new Error('Esse link não é de uma agenda iCal. Use o endereço secreto no formato iCal (termina em .ics).');
  return txt;
}
/** Compromissos entre from e to (ms), com repetições, exceções e fusos resolvidos. */
function expand(text, from, to) {
  const root = new ICAL.Component(ICAL.parse(text));
  root.getAllSubcomponents('vtimezone').forEach((tz) => { try { ICAL.TimezoneService.register(tz); } catch { /* fuso estranho: usa o local */ } });
  const masters = [], exceptions = {};
  for (const c of root.getAllSubcomponents('vevent')) {
    if (/^cancelled$/i.test(c.getFirstPropertyValue('status') || '')) { if (!c.hasProperty('recurrence-id')) continue; }
    if (c.hasProperty('recurrence-id')) (exceptions[c.getFirstPropertyValue('uid')] ||= []).push(c);
    else masters.push(c);
  }
  const out = [];
  const add = (item, start, end) => {
    const s = start.toJSDate().getTime(), e = end ? end.toJSDate().getTime() : s;
    if (e < from || s > to || (e === from && s !== e)) return;
    const c = item.component;
    if (/^cancelled$/i.test(c.getFirstPropertyValue('status') || '')) return;
    const online = c.getFirstPropertyValue('x-google-conference') || c.getFirstPropertyValue('x-microsoft-skypeteamsmeetingurl') || '';
    const link = ([online, item.location, item.description].map((t) => String(t || '').match(MEET)).find(Boolean) || [''])[0];
    out.push({ id: `${item.uid}@${s}`, title: item.summary || 'Sem título', start: s, end: e, allDay: !!start.isDate, location: /^https?:/i.test(item.location || '') ? '' : item.location || '', link });
  };
  const seen = new Set();
  for (const c of masters) {
    try {
      const ev = new ICAL.Event(c);
      seen.add(ev.uid);
      if (!ev.startDate) continue;
      if (!ev.isRecurring()) { add(ev, ev.startDate, ev.endDate); continue; }
      (exceptions[ev.uid] || []).forEach((x) => ev.relateException(x));
      const it = ev.iterator();
      for (let next = it.next(), n = 0; next && n < 20000; next = it.next(), n++) {
        if (next.toJSDate().getTime() > to + 86400000) break;
        if (next.toJSDate().getTime() < from - 40 * 86400000) continue;
        const d = ev.getOccurrenceDetails(next);
        add(d.item, d.startDate, d.endDate);
      }
    } catch { /* um compromisso malformado não derruba a agenda */ }
  }
  // convite avulso para um dia de uma série de outra pessoa
  for (const [uid, list] of Object.entries(exceptions)) if (!seen.has(uid)) for (const c of list) { try { const ev = new ICAL.Event(c); add(ev, ev.startDate, ev.endDate); } catch { /* ignora */ } }
  return out;
}
module.exports = { normalizeUrl, download, expand };
