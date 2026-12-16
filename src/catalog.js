// Serviços que abrem dentro do Jarvis. Usado pela ilha e pelo processo principal.
const CATALOG = {
  // conversas: cada conta tem a própria sessão, então dá para ter vários WhatsApps
  whatsapp: { group: 'chat', name: 'WhatsApp', url: 'https://web.whatsapp.com/', own: /(^|\.)whatsapp\.(com|net)$/, hint: 'No celular: WhatsApp › Aparelhos conectados › Conectar, e leia o código aqui.' },
  teams: { group: 'chat', name: 'Teams', url: 'https://teams.microsoft.com/v2/', own: /teams\.(microsoft|live)\.com$|(^|\.)microsoft\.com$|(^|\.)microsoftonline\.com$|(^|\.)live\.com$|(^|\.)skype\.com$/, hint: 'Entre com sua conta Microsoft uma vez.' },
  telegram: { group: 'chat', name: 'Telegram', url: 'https://web.telegram.org/a/', own: /(^|\.)telegram\.org$/, hint: 'No celular: Configurações › Dispositivos › Conectar, e leia o código aqui.' },
  discord: { group: 'chat', name: 'Discord', url: 'https://discord.com/channels/@me', own: /(^|\.)discord\.com$/, hint: 'Entre uma vez; a conta fica salva.' },
  slack: { group: 'chat', name: 'Slack', url: 'https://app.slack.com/client', own: /(^|\.)slack\.com$/, hint: 'Entre uma vez; a conta fica salva.' },
  messenger: { group: 'chat', name: 'Messenger', url: 'https://www.facebook.com/messages/', own: /(^|\.)(facebook|messenger)\.com$/, hint: 'Entre uma vez; a conta fica salva.' },
  // e-mail e agenda: a mesma conta serve para os dois
  m365: { group: 'mail', name: 'Outlook Web', url: 'https://outlook.office.com/mail/', cal: 'https://outlook.office.com/calendar/', own: /(^|\.)(office|office365|microsoftonline|microsoft|sharepoint|live)\.com$|\.cloud\.microsoft$/, compose: 'https://outlook.office.com/mail/deeplink/compose?', desc: 'E-mail e agenda da empresa ou da escola (Microsoft 365).' },
  outlook: { group: 'mail', name: 'Outlook.com', url: 'https://outlook.live.com/mail/', cal: 'https://outlook.live.com/calendar/', own: /(^|\.)(live|microsoftonline|microsoft|office)\.com$/, compose: 'https://outlook.live.com/mail/0/deeplink/compose?', desc: 'Conta pessoal: Outlook, Hotmail e Live.' },
  google: { group: 'mail', name: 'Google', url: 'https://mail.google.com/mail/', cal: 'https://calendar.google.com/calendar/', own: /(^|\.)google\.com$/, compose: 'https://mail.google.com/mail/?view=cm&fs=1&', desc: 'Gmail e Google Agenda, pessoal ou da empresa (Workspace).' },
  webmail: { group: 'mail', name: 'Outro webmail', custom: true, desc: 'Locaweb, Titan, Zoho, Yahoo ou o endereço de webmail da sua empresa.' },
  // carteira: onde o dinheiro das vendas cai. "api" = o saldo também aparece no resumo (chave só de leitura)
  cakto: { group: 'money', name: 'Cakto', url: 'https://app.cakto.com.br/dashboard', own: /(^|\.)cakto\.com\.br$/, desc: 'Painel, saldo e vendas do dia.',
    api: { sales: true, url: 'https://app.cakto.com.br/dashboard/cakto-api', help: 'Na Cakto: Integrações › Cakto API › Criar Chave de API. Marque só os escopos de leitura “read payments” e “read orders”.', fields: [['client_id', 'Client ID'], ['client_secret', 'Client Secret']] } },
  kiwify: { group: 'money', name: 'Kiwify', url: 'https://dashboard.kiwify.com/', own: /(^|\.)kiwify\.com(\.br)?$/, desc: 'Painel, saldo e vendas do dia.',
    api: { sales: true, url: 'https://dashboard.kiwify.com/', help: 'Na Kiwify: Apps › API › Criar API Key. Marque só as permissões de financeiro e estatísticas.', fields: [['client_id', 'Client ID'], ['client_secret', 'Client Secret'], ['account_id', 'Account ID']] } },
  hotmart: { group: 'money', name: 'Hotmart', url: 'https://app.hotmart.com/', own: /(^|\.)hotmart\.com$/, desc: 'Painel de vendas e saldo.' },
  eduzz: { group: 'money', name: 'Eduzz', url: 'https://orbita.eduzz.com/', own: /(^|\.)eduzz\.com$/, desc: 'Painel de vendas e saldo.' },
  mercadopago: { group: 'money', name: 'Mercado Pago', url: 'https://www.mercadopago.com.br/home', own: /(^|\.)mercado(pago|livre)\.com(\.br)?$/, desc: 'Conta, saldo e cobranças.' },
  asaas: { group: 'money', name: 'Asaas', url: 'https://www.asaas.com/login/auth', own: /(^|\.)asaas\.com$/, desc: 'Painel e saldo da conta.',
    api: { url: 'https://www.asaas.com/customerApiAccessToken/index', help: 'No Asaas: Integrações › Chaves de API. Essa chave dá acesso total à conta; o Jarvis só consulta o saldo.', fields: [['key', 'Chave de API']] } },
  stripe: { group: 'money', name: 'Stripe', url: 'https://dashboard.stripe.com/', own: /(^|\.)stripe\.com$/, desc: 'Painel e saldo da conta.',
    api: { url: 'https://dashboard.stripe.com/apikeys/create', help: 'Na Stripe: Desenvolvedores › Chaves de API › Criar chave restrita, só com leitura de “Balance”.', fields: [['key', 'Chave restrita (rk_live_…)']] } },
  braip: { group: 'money', name: 'Braip', url: 'https://ev.braip.com/login', own: /(^|\.)braip\.com$/, desc: 'Painel de vendas e saldo.' },
  ticto: { group: 'money', name: 'Ticto', url: 'https://dash.ticto.com.br/', own: /(^|\.)ticto\.com\.br$/, desc: 'Painel de vendas e saldo.' },
  perfectpay: { group: 'money', name: 'PerfectPay', url: 'https://app.perfectpay.com.br/', own: /(^|\.)perfectpay\.com\.br$/, desc: 'Painel de vendas e saldo.' },
  moneysite: { group: 'money', name: 'Outra plataforma', custom: true, desc: 'Cole o endereço do painel: banco, corretora, loja.' },
};
// IAs com a conta da própria pessoa (dividem o login com o navegador do Jarvis)
const AI_SITES = {
  claude: { name: 'Claude', url: 'https://claude.ai/new' },
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  gemini: { name: 'Gemini', url: 'https://gemini.google.com/app' },
  xai: { name: 'Grok', url: 'https://grok.com/' },
  perplexity: { name: 'Perplexity', url: 'https://www.perplexity.ai/' },
};
// Atalhos da página inicial do navegador (e do comando "abre o …")
const SITES = {
  google: { name: 'Google', url: 'https://www.google.com/' },
  youtube: { name: 'YouTube', url: 'https://www.youtube.com/' },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com/' },
  tiktok: { name: 'TikTok', url: 'https://www.tiktok.com/foryou' },
  x: { name: 'X', url: 'https://x.com/home' },
  reddit: { name: 'Reddit', url: 'https://www.reddit.com/' },
  github: { name: 'GitHub', url: 'https://github.com/' },
  linkedin: { name: 'LinkedIn', url: 'https://www.linkedin.com/feed/' },
  facebook: { name: 'Facebook', url: 'https://www.facebook.com/' },
  ytmusic: { name: 'YouTube Music', url: 'https://music.youtube.com/' },
};
// Jeitos de navegar, por aba. Cada um tem a própria sessão (login, cookies e histórico separados).
// "chrome" é a sessão de sempre do Jarvis, a mesma das IAs e da música.
const WEB_MODES = {
  chrome: { name: 'Google Chrome', part: 'persist:social', search: 'https://www.google.com/search?q=', engine: 'Google', desc: 'Pesquisa no Google, com os seus favoritos' },
  edge: { name: 'Microsoft Edge', part: 'persist:web-edge', search: 'https://www.bing.com/search?q=', engine: 'Bing', desc: 'Pesquisa no Bing, com login separado' },
  firefox: { name: 'Firefox', part: 'persist:web-firefox', search: 'https://www.google.com/search?q=', engine: 'Google', block: true, desc: 'Bloqueia rastreadores, com login separado' },
  duckduckgo: { name: 'DuckDuckGo', part: 'web-ddg', search: 'https://duckduckgo.com/?q=', engine: 'DuckDuckGo', block: true, private: true, desc: 'Privado: bloqueia rastreadores e apaga tudo ao fechar' },
  tor: { name: 'Tor', part: 'web-tor', search: 'https://duckduckgo.com/?q=', engine: 'DuckDuckGo', block: true, private: true, desc: 'Passa pela rede Tor, abre .onion e apaga tudo ao fechar' },
};
if (typeof module !== 'undefined') module.exports = { CATALOG, AI_SITES, SITES, WEB_MODES };
