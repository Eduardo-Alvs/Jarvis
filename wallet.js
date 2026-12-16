// Carteira: saldo e vendas das plataformas com API oficial. Só leitura: nunca saca, cobra ou altera nada.
const b64 = (s) => Buffer.from(s).toString('base64');
const num = (v) => (v == null || v === '' ? null : Number(v));
const tokens = {}; // id da conta -> { token, until }

async function call(get, url, opts = {}) {
  const r = await get(url, { ...opts, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => null);
  if (r.ok && j) return j;
  if (r.status === 401) throw Object.assign(new Error('Chave recusada. Confira os dados e tente de novo.'), { auth: true });
  if (r.status === 403) throw new Error('Essa chave não tem permissão para ler o saldo. Crie outra com os escopos indicados.');
  throw new Error(j?.message || j?.error_description || j?.detail || `A plataforma respondeu ${r.status}.`);
}
async function oauth(get, id, url, creds) {
  const t = tokens[id];
  if (t && t.secret === creds.client_secret && Date.now() < t.until) return t.token;
  let j;
  try {
    j = await call(get, url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: creds.client_id, client_secret: creds.client_secret }).toString() });
  } catch (e) { throw /respondeu 5|aborted|fetch/i.test(e.message) ? e : new Error('Client ID ou Client Secret recusado.'); }
  if (!j.access_token) throw new Error('Client ID ou Client Secret recusado.');
  tokens[id] = { token: j.access_token, secret: creds.client_secret, until: Date.now() + Math.max(60, (+j.expires_in || 3600) - 120) * 1000 };
  return j.access_token;
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const READ = {
  async cakto(get, id, c) {
    const token = await oauth(get, id, 'https://api.cakto.com.br/public_api/token/', c), headers = { authorization: 'Bearer ' + token };
    const bal = await call(get, 'https://api.cakto.com.br/public_api/balance/', { headers });
    let today = null;
    try {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      let total = 0, count = 0;
      for (let page = 1; page <= 20; page++) {
        const j = await call(get, 'https://api.cakto.com.br/public_api/orders/?' + new URLSearchParams({ status: 'paid', paidAt__gte: start.toISOString(), limit: '50', page: String(page) }), { headers });
        count = j.count ?? count;
        for (const o of j.results || []) total += num(o.amount) || 0;
        if (!j.next) break;
      }
      today = { count, total, kind: 'bruto' };
    } catch { /* chave sem o escopo de pedidos: mostra só o saldo */ }
    // "pendente" soma o que ainda vai liberar; as parcelas da Cakto não se sobrepõem
    return { available: num(bal.available), pending: (num(bal.pending) || 0) + (num(bal.anticipatable) || 0) + (num(bal.reserved) || 0), currency: 'BRL', today };
  },
  async kiwify(get, id, c) {
    const token = await oauth(get, id, 'https://public-api.kiwify.com/v1/oauth/token', c);
    const headers = { authorization: 'Bearer ' + token, 'x-kiwify-account-id': c.account_id };
    const raw = await call(get, 'https://public-api.kiwify.com/v1/balance', { headers });
    const list = Array.isArray(raw) ? raw : Array.isArray(raw.data) ? raw.data : [raw];
    const sum = (k) => list.reduce((t, x) => t + (num(x[k]) || 0), 0) / 100; // valores em centavos
    let today = null;
    try {
      const d = new Date(), next = new Date(d.getTime() + 86400000);
      const s = await call(get, 'https://public-api.kiwify.com/v1/stats?' + new URLSearchParams({ start_date: ymd(d), end_date: ymd(next) }), { headers });
      today = { count: num(s.total_sales) || 0, total: (num(s.total_net_amount) || 0) / 100, kind: 'líquido' };
    } catch { /* sem permissão de estatísticas */ }
    return { available: sum('available'), pending: sum('pending'), currency: 'BRL', today };
  },
  async asaas(get, _id, c) {
    const j = await call(get, 'https://api.asaas.com/v3/finance/balance', { headers: { access_token: c.key, 'User-Agent': 'Jarvis' } });
    return { available: num(j.balance), pending: null, currency: 'BRL', today: null };
  },
  async stripe(get, _id, c) {
    const j = await call(get, 'https://api.stripe.com/v1/balance', { headers: { authorization: 'Basic ' + b64(c.key + ':') } });
    const cur = (j.available || []).some((x) => x.currency === 'brl') ? 'brl' : j.available?.[0]?.currency || 'brl';
    const sum = (k) => (j[k] || []).filter((x) => x.currency === cur).reduce((t, x) => t + x.amount, 0) / 100;
    return { available: sum('available'), pending: sum('pending'), currency: cur.toUpperCase(), today: null };
  },
};
const supports = (svc) => !!READ[svc];
const read = (get, svc, id, creds) => READ[svc](get, id, creds);
const forget = (id) => { delete tokens[id]; };
module.exports = { supports, read, forget };
