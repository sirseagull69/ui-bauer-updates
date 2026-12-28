const { contextBridge, ipcRenderer } = require('electron');
const listeners = new Map();
const events = new Map();
ipcRenderer.on('bauer:event', (e, m) => { const f = events.get(m.id); if (f) f(m.m); });
let onUpd = null, lastUpd = null;
ipcRenderer.on('bauer:text', (e, m) => { const f = listeners.get(m.id); if (f) f(m.text); });
ipcRenderer.on('bauer:update', (e, m) => { lastUpd = m; if (onUpd) onUpd(m); });
contextBridge.exposeInMainWorld('bauer', {
  run: (id, input, model) => ipcRenderer.invoke('bauer:run', { id, input: String(input), model: String(model || '') }),
  make: async (id, kind, opts, fn) => { events.set(id, fn); try { return await ipcRenderer.invoke('bauer:make', { id, kind, opts }); } finally { events.delete(id); } },
  enough: id => ipcRenderer.send('bauer:enough', id),
  abort: id => ipcRenderer.send('bauer:abort', id),
  onText: (id, fn) => { listeners.set(id, fn); return () => listeners.delete(id); },
  save: (name, html) => ipcRenderer.invoke('bauer:save', { name, html }),
  info: () => ipcRenderer.invoke('bauer:info'),
  checkUpdate: () => ipcRenderer.send('bauer:checkUpdate'),
  installUpdate: () => ipcRenderer.send('bauer:installUpdate'),
  onUpdate: fn => { onUpd = fn; if (lastUpd) fn(lastUpd); }
});
