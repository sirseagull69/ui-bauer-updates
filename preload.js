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
  antwort: (id, frage, antwort) => ipcRenderer.send('bauer:antwort', { id, frage: String(frage), antwort: String(antwort) }),
  abort: id => ipcRenderer.send('bauer:abort', id),
  onText: (id, fn) => { listeners.set(id, fn); return () => listeners.delete(id); },
  save: (name, html) => ipcRenderer.invoke('bauer:save', { name, html }),
  exportieren: text => ipcRenderer.invoke('bauer:exportieren', String(text)),
  online: {
    status: () => ipcRenderer.invoke('bauer:online:status'), verbinden: key => ipcRenderer.invoke('bauer:online:verbinden', String(key)), trennen: () => ipcRenderer.invoke('bauer:online:trennen'),
    hoch: ({ name, html, projekt }) => ipcRenderer.invoke('bauer:online:hoch', { name: String(name), html: String(html), projekt: projekt ? String(projekt) : '' }), weg: projekt => ipcRenderer.invoke('bauer:online:weg', String(projekt))
  },
  turbo: { status: () => ipcRenderer.invoke('bauer:turbo:status'), verbinden: key => ipcRenderer.invoke('bauer:turbo:verbinden', String(key)), trennen: () => ipcRenderer.invoke('bauer:turbo:trennen'), grenze: n => ipcRenderer.invoke('bauer:turbo:grenze', Number(n)) },
  antworten: { fragen: x => ipcRenderer.invoke('bauer:antworten:fragen', x), stand: () => ipcRenderer.invoke('bauer:antworten:stand'), halt: () => ipcRenderer.send('bauer:antworten:halt') },
  stelle: r => ipcRenderer.invoke('bauer:stelle', r),
  schriften: () => ipcRenderer.invoke('bauer:schriften'),
  aussehen: (quelle, dunkel) => ipcRenderer.send('bauer:aussehen', { quelle: String(quelle), dunkel: !!dunkel }),
  info: () => ipcRenderer.invoke('bauer:info'),
  checkUpdate: () => ipcRenderer.send('bauer:checkUpdate'),
  installUpdate: () => ipcRenderer.send('bauer:installUpdate'),
  onUpdate: fn => { onUpd = fn; if (lastUpd) fn(lastUpd); }
});
