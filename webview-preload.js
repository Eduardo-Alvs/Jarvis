// Roda dentro do WhatsApp Web / Teams: redireciona as notificações do site
// para a ilha do Jarvis em vez do pop-up padrão do Windows.
const { contextBridge, ipcRenderer, webFrame } = require('electron');

contextBridge.exposeInMainWorld('__jarvisNotify', (title, body) => {
  ipcRenderer.send('webview:notify', { title: String(title || ''), body: String(body || ''), host: location.hostname });
});

webFrame.executeJavaScript(`(() => {
  const Native = window.Notification;
  if (!Native || window.__jarvisPatched) return;
  window.__jarvisPatched = true;
  function JarvisNotification(title, opts) {
    try { window.__jarvisNotify(title, opts && opts.body); } catch (e) {}
    const n = new EventTarget();
    Object.assign(n, { title, body: opts && opts.body, tag: opts && opts.tag, close() {}, onclick: null, onclose: null });
    return n;
  }
  Object.defineProperty(JarvisNotification, 'permission', { get: () => 'granted' });
  JarvisNotification.requestPermission = (cb) => { cb && cb('granted'); return Promise.resolve('granted'); };
  window.Notification = JarvisNotification;
})();`).catch(() => {});
