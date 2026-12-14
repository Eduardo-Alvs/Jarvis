const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (ch) => (cb) => ipcRenderer.on(ch, (_e, data) => cb(data));

contextBridge.exposeInMainWorld('jarvis', {
  resize: (w, h, mode) => ipcRenderer.invoke('island:resize', w, h, mode),
  setMini: (on) => ipcRenderer.invoke('island:mini', on),
  onMini: (cb) => ipcRenderer.on('island:mini', (_e, on) => cb(on)),
  onBlur: on('island:blur'),
  drag: (phase) => ipcRenderer.send('island:drag', phase),
  onToggle: on('island:toggle'),

  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (patch) => ipcRenderer.invoke('config:save', patch),

  onMedia: on('media'),
  media: (cmd) => ipcRenderer.send('media:cmd', cmd),

  weather: () => ipcRenderer.invoke('weather'),
  search: (q) => ipcRenderer.invoke('search', q),
  aiConnect: (provider, key) => ipcRenderer.invoke('ai:connect', provider, key),
  aiConnectCancel: () => ipcRenderer.send('ai:connect-cancel'),
  musicSearch: (q, source) => ipcRenderer.invoke('music:search', q, source),
  musicPlay: (item) => ipcRenderer.invoke('music:play', item),
  spotify: (action, arg) => ipcRenderer.invoke('music:spotify', action, arg),
  ai: (messages) => ipcRenderer.invoke('ai:chat', messages),
  aiJson: (messages) => ipcRenderer.invoke('ai:json', messages),

  transcribe: (audio, mime) => ipcRenderer.invoke('voice:transcribe', { audio, mime }),
  onPushToTalk: on('voice:ptt'),

  addApps: (items) => ipcRenderer.invoke('apps:add', items),
  removeApp: (id) => ipcRenderer.invoke('apps:remove', id),
  renameApp: (id, name) => ipcRenderer.invoke('apps:rename', id, name),
  launchApp: (id, files) => ipcRenderer.invoke('apps:launch', id, files),
  pathForFile: (file) => webUtils.getPathForFile(file),

  scanApps: () => ipcRenderer.invoke('apps:scan'),
  onAppsChanged: on('apps:changed'),
  serviceIcons: () => ipcRenderer.invoke('icons:services'),
  openPath: (p) => ipcRenderer.send('open:path', p),

  onChatOpen: on('chat:open'),
  onNotify: on('notify'),

  onCallExternal: on('call:external'),
  callExternal: (action) => ipcRenderer.invoke('call:external', action),
  sendCallState: (s) => ipcRenderer.send('call:state', s),
  onCallRemote: on('call:remote'),

  phoneInfo: () => ipcRenderer.invoke('phone:info'),
  phoneReset: () => ipcRenderer.invoke('phone:reset'),
  onPhoneHello: on('phone:hello'),
  onRemoteCommand: on('remote:command'),
  remoteReply: (id, text) => ipcRenderer.send('remote:reply', { id, text }),
  sendToPhone: (text) => ipcRenderer.invoke('ntfy:send', text),

  btList: () => ipcRenderer.invoke('bt:list'),
  btRadio: (on) => ipcRenderer.invoke('bt:radio', on),
  btSet: (address, connect) => ipcRenderer.invoke('bt:set', address, connect),

  sysInfo: (part) => ipcRenderer.invoke('sys:info', part),
  sysRefresh: () => ipcRenderer.invoke('sys:refresh'),
  sysLive: () => ipcRenderer.invoke('sys:live'),
  sysTemps: () => ipcRenderer.invoke('sys:temps'),
  waCall: (act) => ipcRenderer.invoke('wa:call', act),
  onWaCallWin: (cb) => ipcRenderer.on('wa:callwin', (_e, open) => cb(open)),
  onCallIncoming: (cb) => ipcRenderer.on('call:incoming', (_e, inc) => cb(inc)),
  sysExport: (report) => ipcRenderer.invoke('sys:export', report),
  copy: (text) => ipcRenderer.invoke('clipboard:write', text),
  pickApps: (folder) => ipcRenderer.invoke('apps:pick', folder),

  openExternal: (url) => ipcRenderer.send('open:external', url),
  quit: () => ipcRenderer.send('app:quit'),
});
