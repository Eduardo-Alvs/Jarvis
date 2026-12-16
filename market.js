// Bolsa, moedas e cripto: cotações públicas do Yahoo Finance (sem chave, com até 15 min de atraso).
const HOST = 'https://query1.finance.yahoo.com';
const RANGES = { '1d': '5m', '5d': '30m', '1mo': '1d', '6mo': '1d', '1y': '1wk' };
const NICE = { '^BVSP': 'Ibovespa', 'BRL=X': 'Dólar', 'EURBRL=X': 'Euro', 'GBPBRL=X': 'Libra', 'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ethereum', '^GSPC': 'S&P 500', '^IXIC': 'Nasdaq', '^DJI': 'Dow Jones', 'IFIX.SA': 'IFIX' };
const TYPE = { EQUITY: 'Ação', ETF: 'ETF', INDEX: 'Índice', CURRENCY: 'Moeda', CRYPTOCURRENCY: 'Cripto', MUTUALFUND: 'Fundo', FUTURE: 'Futuro' };
let get;
function init(fetcher) { get = fetcher; }

async function chart(symbol, range = '1d') {
  const r0 = RANGES[range] ? range : '1d';
  const r = await get(`${HOST}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${r0}&interval=${RANGES[r0]}`, { signal: AbortSignal.timeout(9000) });
  const j = await r.json().catch(() => null);
  const res = j?.chart?.result?.[0];
  if (!res) throw new Error(j?.chart?.error?.description ? 'Não encontrei esse código.' : 'Cotações indisponíveis agora (' + r.status + ').');
  const m = res.meta, close = res.indicators?.quote?.[0]?.close || [];
  const points = (res.timestamp || []).map((t, i) => [t * 1000, close[i]]).filter((p) => p[1] != null);
  // variação do dia compara com o fechamento anterior; nos períodos maiores, com o início do período
  const base = r0 === '1d' ? (m.previousClose ?? m.chartPreviousClose) : (m.chartPreviousClose ?? points[0]?.[1]);
  const price = m.regularMarketPrice;
  return {
    symbol, range: r0, name: NICE[symbol] || m.longName || m.shortName || symbol, code: symbol.replace(/\.SA$/, ''),
    type: TYPE[m.instrumentType] || '', currency: m.instrumentType === 'INDEX' ? '' : m.currency, price, base,
    change: base ? price - base : 0, pct: base ? (price / base - 1) * 100 : 0,
    high: m.regularMarketDayHigh, low: m.regularMarketDayLow, yearHigh: m.fiftyTwoWeekHigh, yearLow: m.fiftyTwoWeekLow,
    at: (m.regularMarketTime || 0) * 1000, points,
  };
}
async function quotes(symbols) {
  return Promise.all(symbols.slice(0, 30).map((s) => chart(s).catch((e) => ({ symbol: s, name: NICE[s] || s, code: s.replace(/\.SA$/, ''), error: e.message }))));
}
async function search(q) {
  const r = await get(`${HOST}/v1/finance/search?quotesCount=10&newsCount=0&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Busca indisponível agora (' + r.status + ').');
  return ((await r.json()).quotes || []).filter((x) => x.symbol && TYPE[x.quoteType])
    .sort((a, b) => /\.SA$/.test(b.symbol) - /\.SA$/.test(a.symbol)) // B3 primeiro
    .map((x) => ({ symbol: x.symbol, name: NICE[x.symbol] || x.longname || x.shortname || x.symbol, type: TYPE[x.quoteType], exchange: x.exchDisp || '' }));
}
module.exports = { init, chart, quotes, search };
