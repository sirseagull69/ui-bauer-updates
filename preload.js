const { contextBridge, ipcRenderer } = require('electron');
const listeners = new Map();
let onUpd = null, lastUpd = null;
ipcRenderer.on('bauer:text', (e, m) => { const f = listeners.get(m.id); if (f) f(m.text); });
ipcRenderer.on('bauer:update', (e, m) => { lastUpd = m; if (onUpd) onUpd(m); });
contextBridge.exposeInMainWorld('bauer', {
  run: (id, input, model) => ipcRenderer.invoke('bauer:run', { id, input: String(input), model: String(model || '') }),
  abort: id => ipcRenderer.send('bauer:abort', id),
  onText: (id, fn) => { listeners.set(id, fn); return () => listeners.delete(id); },
  info: () => ipcRenderer.invoke('bauer:info'),
  checkUpdate: () => ipcRenderer.send('bauer:checkUpdate'),
  installUpdate: () => ipcRenderer.send('bauer:installUpdate'),
  onUpdate: fn => { onUpd = fn; if (lastUpd) fn(lastUpd); }
});
