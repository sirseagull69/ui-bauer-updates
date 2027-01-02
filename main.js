const { createAntworten, SYSTEM: ANTWORT_SYSTEM } = require('./antworten');
const { app, BrowserWindow, ipcMain, shell, dialog, Notification, Menu, safeStorage, screen, nativeTheme } = require('electron');
const path = require('path'), fs = require('fs');
const { runClaude } = require('./runner');
const { createEngine, SYSTEM } = require('./engine');
const { einbetten, daten: schriftDaten } = require('./schriften');
const { inspect } = require('./inspector'), { fotos } = require('./fotos'), { altseite } = require('./altseite'), { abschotten, eigene } = require('./schutz'), { createOnline } = require('./online'), { createTurbo } = require('./turbo');

const runs = new Map();
let win, sysFile, workDir, stateFile, updater = null, updating = false;
// Selbsttest für den Release-Bau: die gepackte App startet, prüft ihre Teile und beendet sich. Mit eigenem Datenordner.
const selbsttest = process.argv.includes('--selbsttest');
if (selbsttest) app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'gnista-test-')));

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
// Testfassungen über electron.exe bekommen eine eigene Kennung. Für Meldungen legt Electron eine Verknüpfung im Startmenü an:
// Mit derselben Kennung nahm Windows deren Electron-Logo auch für die installierte App.
if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'de.sirseagull.uibauer' : 'de.sirseagull.uibauer.test');

const send = (ch, m) => { if (win && !win.isDestroyed()) win.webContents.send(ch, m); };

// Fenstergröße und -position merken
function loadState() { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')) || {}; } catch (e) { return {}; } }
// Die gemerkte Lage gilt nur, wenn man das Fenster dort auch greifen kann: Ein abgesteckter zweiter Bildschirm ließ es sonst im Nichts aufgehen
function lage(b) {
  b = b || {}; const da = [b.x, b.y, b.width, b.height].every(Number.isFinite) && screen.getAllDisplays().some(({ workArea: a }) => b.x < a.x + a.width - 100 && b.x + b.width > a.x + 100 && b.y > a.y - 30 && b.y < a.y + a.height - 60);
  return Object.assign({ width: b.width > 0 ? b.width : 1320, height: b.height > 0 ? b.height : 880 }, da ? { x: b.x, y: b.y } : {});
}
function saveState() {
  if (!win || win.isDestroyed()) return;
  try { fs.writeFileSync(stateFile, JSON.stringify({ bounds: win.getNormalBounds(), max: win.isMaximized() })); } catch (e) {}
}

// Aufträge nimmt die App nur von ihrer eigenen Oberfläche an, nie aus einer Vorschau oder einer fremden Seite
const eigenesFenster = e => !!(win && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame && !e.senderFrame.parent && eigene(e.senderFrame.url));
const annehmen = (name, f) => ipcMain.handle(name, (e, x) => { if (!eigenesFenster(e)) throw new Error('Nicht erlaubt'); return f(e, x); });
const hoeren = (name, f) => ipcMain.on(name, (e, x) => { if (eigenesFenster(e)) f(e, x); });

function createWindow() {
  const st = loadState();
  win = new BrowserWindow({
    ...lage(st.bounds), minWidth: 420, minHeight: 560,
    backgroundColor: '#fdfaf6', title: 'Gnista Builder', autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  if (st.max) win.maximize();
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.on('close', e => {
    saveState(); if (updating || !runs.size) return;
    if (dialog.showMessageBoxSync(win, { type: 'question', message: 'Es wird gerade noch gebaut.', detail: 'Wenn du jetzt schließt, bricht der Bau ab. Ist der Verlauf an, liegen schon fertige Entwürfe beim nächsten Start darin.', buttons: ['Weiter bauen', 'Trotzdem schließen'], defaultId: 0, cancelId: 0, noLink: true }) === 0) e.preventDefault();
  });
  win.on('focus', () => win.flashFrame(false));
  win.on('closed', () => { for (const r of runs.values()) r.kill(); app.quit(); });
  abschotten(win.webContents).then(() => { if (!win.isDestroyed()) win.loadFile('index.html'); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!eigene(url)) e.preventDefault(); });
}

// Ohne Electrons Standardmenü: Strg+R würde die Oberfläche mitten im Bau neu laden. Nur die Vergrößerung bleibt.
function menue() { Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Ansicht', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomIn', accelerator: 'CommandOrControl+=', visible: false }, { role: 'zoomOut' }] }])); }

function testen() {
  const fehler = [], ende = (code, t) => { if (t) console.error('Selbsttest: ' + t); app.exit(code); };
  setTimeout(() => ende(1, 'Zeit abgelaufen'), 45000);
  win.webContents.on('console-message', e => { if (e.level === 'error') fehler.push(e.message); });
  win.webContents.on('preload-error', (e, p, x) => fehler.push(x.message));
  win.webContents.on('did-fail-load', (e, c, t) => ende(1, t));
  win.webContents.once('did-finish-load', () => setTimeout(async () => {
    try {
      require('electron-updater'); // fehlt er, könnte sich die App nie wieder selbst aktualisieren
      new (require('@anthropic-ai/sdk').Anthropic)({ apiKey: 'test' }); // Turbo
      const ok = await win.webContents.executeJavaScript("!!(window.bauer && window.bauer.make && document.getElementById('secApp') && !document.getElementById('secApp').hidden)");
      const { inspect } = require('./inspector'), r = await inspect('<!DOCTYPE html><html><head></head><body><h1>Selbsttest der Prüfung</h1></body></html>');
      if (!ok) fehler.push('Oberfläche ist nicht vollständig gestartet');
      if (!r.shots.length) fehler.push('Prüfung liefert keine Bilder: ' + r.issues.map(i => i.text).join(', '));
    } catch (x) { fehler.push(String(x && x.message || x)); }
    ende(fehler.length ? 1 : 0, fehler.join(' | '));
  }, 1500));
}

// Schlüssel für Vercel und die Claude-API: Windows verschlüsselt sie für das eigene Benutzerkonto. Die Oberfläche bekommt sie nie zu sehen.
function ablage(datei) {
  return {
    laden: () => { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(datei))); } catch (e) { return null; } },
    sichern: x => { const neu = datei + '.neu'; if (!x) { fs.rmSync(neu, { force: true }); return fs.rmSync(datei, { force: true }); }
      if (!safeStorage.isEncryptionAvailable()) throw Object.assign(new Error('Windows kann den Schlüssel gerade nicht verschlüsseln. Er wurde nicht gespeichert.'), { klar: true });
      try { fs.writeFileSync(neu, safeStorage.encryptString(JSON.stringify(x))); fs.renameSync(neu, datei); } finally { fs.rmSync(neu, { force: true }); } }
  };
}

// Fertig, während du woanders bist: Meldung und blinkendes Symbol
function melden(title, body) {
  if (!win || win.isDestroyed() || win.isFocused()) return; win.flashFrame(true);
  if (Notification.isSupported()) { const n = new Notification({ title, body, icon: path.join(__dirname, 'build', 'icon.png') }); n.on('click', () => { if (win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }); n.show(); }
}

// Auto-Update über GitHub-Releases (Repo steht in package.json unter build.publish)
function setupUpdater() {
  if (!app.isPackaged) return;
  try { updater = require('electron-updater').autoUpdater; } catch (e) { return; }
  updater.autoDownload = true; updater.autoInstallOnAppQuit = true;
  updater.on('checking-for-update', () => send('bauer:update', { state: 'checking' }));
  updater.on('update-available', i => send('bauer:update', { state: 'downloading', version: i.version, percent: 0 }));
  updater.on('update-not-available', () => send('bauer:update', { state: 'none' }));
  updater.on('download-progress', p => send('bauer:update', { state: 'downloading', percent: Math.round(p.percent || 0) }));
  updater.on('update-downloaded', i => send('bauer:update', { state: 'ready', version: i.version }));
  updater.on('error', e => send('bauer:update', { state: 'error', message: String((e && e.message) || e).split('\n')[0].slice(0, 200) }));
  const check = () => updater.checkForUpdates().catch(() => {});
  setTimeout(check, 4000); setInterval(check, 4 * 60 * 60 * 1000);
}

app.whenReady().then(() => {
  const dir = app.getPath('userData'), turbo = createTurbo(ablage(path.join(dir, 'turbo.bin')));
  workDir = path.join(dir, 'arbeitsordner'); fs.mkdirSync(workDir, { recursive: true });
  sysFile = path.join(dir, 'system-prompt.txt'); fs.writeFileSync(sysFile, SYSTEM, 'utf8');
  stateFile = path.join(dir, 'fenster.json');
  annehmen('bauer:run', async (e, { id, input, model }) => {
    const r = runClaude({ input, model, sysFile, cwd: workDir, onText: text => { if (!e.sender.isDestroyed()) e.sender.send('bauer:text', { id, text }); } });
    runs.set(id, r);
    try { const out = await r.promise; return { text: out.text, error: out.error }; } finally { runs.delete(id); }
  });
  // Der große Ablauf: kind ist 'build' (neu) oder 'edit' (vorhandene Oberfläche ändern)
  annehmen('bauer:make', async (e, { id, kind, opts }) => {
    let genug = false; const gesagt = [], ac = new AbortController(), kids = new Set(), model = String(opts.model || '');
    runs.set(id, { kill: () => { ac.abort(); kids.forEach(k => k.kill()); }, enough: () => { genug = true; kids.forEach(k => k.kill()); }, antwort: a => { if (gesagt.length < 2) gesagt.push(a); } });
    const emit = m => { if (!e.sender.isDestroyed()) e.sender.send('bauer:event', { id, m }); };
    const normal = o => runClaude(Object.assign({ model, sysFile, cwd: workDir, onModel: name => emit({ stage: 'model', name }), onWarten: grund => emit({ stage: 'warten', grund }) }, o));
    const tb = opts.turbo === true ? turbo.bau({ ersatz: normal, melden: x => emit({ stage: 'turbo', usd: x.usd, grund: x.grund }) }) : null;
    const ask = async o => { const r = tb ? tb.start(Object.assign({ onModel: name => emit({ stage: 'model', name }) }, o)) : normal(o); kids.add(r); try { return await r.promise; } finally { kids.delete(r); } };
    const balken = v => { if (win && !win.isDestroyed()) win.setProgressBar(v); }; balken(2);
    try { const eng = createEngine({ ask, inspect: (h, on) => inspect(einbetten(h), ac.signal, on), fotos: s => fotos(s, ac.signal), altseite: (a, melden) => altseite(a, { signal: ac.signal, melden }), emit, signal: ac.signal, enough: () => genug, antworten: () => gesagt }); const r = await (kind === 'edit' ? eng.edit(opts) : eng.build(opts)); if (tb) r.turbo = { usd: tb.kosten(), grund: tb.grund() }; melden(kind === 'edit' ? 'Änderung ist fertig' : '„' + r.best.name + '“ ist fertig', String(opts.wish || opts.ask || '').slice(0, 120)); return r; }
    catch (x) { if (!ac.signal.aborted) melden('Das hat nicht geklappt', (x && x.message) || ''); return { error: (x && x.message) || 'Das hat nicht geklappt.', aborted: ac.signal.aborted }; }
    finally { ac.abort(); runs.delete(id); balken(-1); }
  });
  // Titelleiste und Fenstergrund gehen mit der Oberfläche mit
  hoeren('bauer:aussehen', (e, x) => { const q = x && x.quelle === 'dark' ? 'dark' : 'system'; if (nativeTheme.themeSource !== q) nativeTheme.themeSource = q; if (win && !win.isDestroyed()) win.setBackgroundColor(x && x.dunkel ? '#18110e' : '#fdfaf6'); });
  hoeren('bauer:enough', (e, id) => { const r = runs.get(id); if (r && r.enough) r.enough(); }); // Nachbessern überspringen, bisher Bester gilt
  hoeren('bauer:antwort', (e, x) => { const r = x && runs.get(x.id); if (r && r.antwort) r.antwort({ frage: String(x.frage), antwort: String(x.antwort) }); }); // Rückfrage beantwortet, gebaut wird weiter
  hoeren('bauer:abort', (e, id) => { const r = runs.get(id); if (r) r.kill(); });
  annehmen('bauer:schriften', () => schriftDaten()); // mitgelieferte Schriften für Vorschau, Speichern und Online-Stellen
  // Foto der Vorschau mit der angeklickten Stelle: das ganze Bild und bei einem Punkt ein Ausschnitt darum
  annehmen('bauer:stelle', async (e, r) => {
    const z = win.webContents.getZoomFactor(), n = v => Math.max(0, Math.round((Number(v) || 0) * z)), f = { x: n(r.x), y: n(r.y), width: n(r.w), height: n(r.h) }; if (!f.width || !f.height) return null;
    const b = await win.webContents.capturePage(f), g = b.getSize(); if (!g.width || !g.height) return null; const out = { ganz: b.resize({ width: Math.min(1200, g.width), quality: 'good' }).toJPEG(80).toString('base64') };
    if (typeof r.px === 'number' && typeof r.py === 'number') { const k = Math.round(Math.min(g.width, g.height) * .36), an = (v, max) => Math.max(0, Math.min(max - k, Math.round(v * max - k / 2))); out.nah = b.crop({ x: an(r.px, g.width), y: an(r.py, g.height), width: k, height: k }).resize({ width: Math.min(600, k), quality: 'good' }).toJPEG(82).toString('base64'); }
    return out;
  });
  annehmen('bauer:save', async (e, { name, html }) => {
    const datei = String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().slice(0, 60) || 'Oberfläche';
    const r = await dialog.showSaveDialog(win, { title: 'Als Datei speichern', defaultPath: path.join(app.getPath('documents'), datei + '.html'), filters: [{ name: 'Webseite', extensions: ['html'] }] });
    if (r.canceled || !r.filePath) return {};
    try { await fs.promises.writeFile(r.filePath, String(html), 'utf8'); return { file: path.basename(r.filePath) }; } catch (x) { return { error: 'Speichern hat nicht geklappt: ' + (x.code || x.message) }; }
  });
  // Umzug auf den Heimserver: alle Entwürfe als eine Datei. Die Oberfläche kennt keine Schlüssel, also stehen auch keine darin
  annehmen('bauer:exportieren', async (e, text) => {
    const r = await dialog.showSaveDialog(win, { title: 'Alles exportieren', defaultPath: path.join(app.getPath('documents'), 'Gnista-Export-' + new Date().toISOString().slice(0, 10) + '.json'), filters: [{ name: 'Gnista-Export', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return {};
    try { await fs.promises.writeFile(r.filePath, String(text), 'utf8'); return { file: path.basename(r.filePath) }; } catch (x) { return { error: 'Exportieren hat nicht geklappt: ' + (x.code || x.message) }; }
  });
  // Echte Antworten für gebaute Chat-Apps in der Vorschau: eigener Auftrag, kein Turbo, kein Guthaben
  const frageSys = path.join(dir, 'antwort-prompt.txt'), zaehler = path.join(dir, 'antworten.json'); fs.writeFileSync(frageSys, ANTWORT_SYSTEM, 'utf8');
  const antworten = createAntworten({ ask: o => runClaude(Object.assign({ sysFile: frageSys, cwd: workDir }, o)), laden: () => JSON.parse(fs.readFileSync(zaehler, 'utf8')), sichern: l => fs.writeFileSync(zaehler, JSON.stringify(l), 'utf8') });
  annehmen('bauer:antworten:fragen', (e, x) => antworten.fragen(x)); annehmen('bauer:antworten:stand', () => antworten.stand()); hoeren('bauer:antworten:halt', () => antworten.halt()); app.on('before-quit', () => antworten.halt());
  const online = createOnline(Object.assign({ fetch }, ablage(path.join(dir, 'vercel.bin'))));
  for (const k of ['status', 'verbinden', 'trennen', 'hoch', 'weg']) annehmen('bauer:online:' + k, (e, x) => online[k](x));
  for (const k of ['status', 'verbinden', 'trennen', 'grenze']) annehmen('bauer:turbo:' + k, (e, x) => turbo[k](x));
  annehmen('bauer:info', () => ({ version: app.getVersion(), updates: app.isPackaged }));
  hoeren('bauer:checkUpdate', () => { if (updater) updater.checkForUpdates().catch(() => {}); else send('bauer:update', { state: 'error', message: 'Updates gibt es nur in der installierten App.' }); });
  hoeren('bauer:installUpdate', () => { if (updater) { updating = true; saveState(); updater.quitAndInstall(true, true); } });
  menue(); createWindow(); if (selbsttest) testen(); else setupUpdater();
});
app.on('window-all-closed', () => { if (win && !win.isDestroyed()) return; for (const r of runs.values()) r.kill(); app.quit(); });
