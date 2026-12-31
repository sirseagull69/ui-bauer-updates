// Der Prüfer: Electron mit inspector.js, unverändert wie in der Windows-App. Läuft in einem eigenen Container ohne Netz und ohne Geheimnisse
// und nimmt Aufträge nur über eine Socket-Datei an.
const { app, BrowserWindow, nativeImage, session, protocol } = require('electron');
const http = require('http'), fs = require('fs'), path = require('path');
const { inspect } = require('../../inspector'); // muss vor dem Start der App stehen
const SOCKET = process.env.PRUEFER_SOCKET || '/verbindung/pruefer.sock', MAX = 60 * 1024 * 1024;
// Ohne Grafikkarte rechnet SwiftShader 3D auf dem Prozessor. Chromium schaltet das nur noch auf Wunsch ein, ohne fehlt WebGL und jede 3D-Seite bekäme einen falschen Mangel
app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.disableHardwareAcceleration(); app.on('window-all-closed', () => {});

const lesen = q => new Promise((ja, nein) => { const t = []; let n = 0; q.on('data', d => { n += d.length; if (n > MAX) { q.destroy(); nein(new Error('zu groß')); } else t.push(d); }); q.on('end', () => ja(Buffer.concat(t))); q.on('error', nein); });
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timeout')), ms); })]).finally(() => clearTimeout(t)); };

// Fotos verkleinern: gleich wie in fotos.js, nur hier, damit fremde Bilddateien nie neben dem Zugang zu Claude geöffnet werden
function klein(roh) {
  const im = nativeImage.createFromBuffer(roh), g = im.getSize(); if (!g.width || !g.height) throw new Error('leer');
  const mal = (max, q) => { const k = Math.min(1, max / Math.max(g.width, g.height)); return (k < 1 ? im.resize({ width: Math.round(g.width * k), height: Math.round(g.height * k), quality: 'best' }) : im).toJPEG(q).toString('base64'); };
  return { w: g.width, h: g.height, klein: mal(800, 72), voll: mal(1600, 82) };
}

// Foto der angeklickten Stelle: Das Abbild kommt aus der Vorschau, so wie sie dort gerade aussieht, und wird hier in derselben Größe gezeichnet
let ses = null, inhalt = '';
function abgeschottet() {
  if (ses) return ses; ses = session.fromPartition('stelle'); ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(data|blob|about|devtools|pruefseite):/i.test(d.url) }));
  ses.protocol.handle('pruefseite', () => new Response(inhalt, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'none'; sandbox allow-scripts" } }));
  ses.setPermissionRequestHandler((w, p, cb) => cb(false)); ses.on('will-download', e => e.preventDefault()); return ses;
}
let kette = Promise.resolve(); const nacheinander = f => { const p = kette.then(f, f); kette = p.catch(() => {}); return p; };
async function stelle({ html, w, h, px, py }) {
  const B = Math.max(200, Math.min(3000, Math.round(w) || 0)), H = Math.max(150, Math.min(3000, Math.round(h) || 0));
  const win = new BrowserWindow({ show: false, width: B, height: H, webPreferences: { session: abgeschottet(), sandbox: true, contextIsolation: true, nodeIntegration: false, offscreen: true, backgroundThrottling: false, disableDialogs: true } }), c = win.webContents;
  try {
    c.setAudioMuted(true); c.setWindowOpenHandler(() => ({ action: 'deny' })); inhalt = String(html); win.setContentSize(B, H);
    await limit(c.loadURL('about:blank'), 10000); c.debugger.attach('1.3'); const cdp = (m, p) => limit(c.debugger.sendCommand(m, p), 10000);
    await cdp('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: false }); await limit(c.loadURL('pruefseite://stelle'), 10000);
    // Rollstand und oberste Ebene (Dialoge, Marke) stehen als Merkmale am Element
    await limit(c.executeJavaScriptInIsolatedWorld(999, [{ code: '(' + (async () => {
      document.querySelectorAll('[data-gnista-modal]').forEach(e => { e.removeAttribute('open'); try { e.showModal(); } catch (x) { e.setAttribute('open', ''); } }); document.querySelectorAll('[data-gnista-offen]').forEach(e => { try { e.showPopover(); } catch (x) {} });
      if (document.fonts) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]);
      document.querySelectorAll('[data-gnista-roll]').forEach(e => { const [x, y] = e.dataset.gnistaRoll.split(',').map(Number); e.scrollTo({ left: x, top: y, behavior: 'instant' }); }); await new Promise(r => setTimeout(r, 120));
    }).toString() + ')()' }]), 8000);
    const b = nativeImage.createFromBuffer(Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')), g = b.getSize(); if (!g.width || !g.height) return {};
    const out = { ganz: (g.width > 1200 ? b.resize({ width: 1200, quality: 'good' }) : b).toJPEG(80).toString('base64') };
    if (typeof px === 'number' && typeof py === 'number') { const k = Math.round(Math.min(g.width, g.height) * .36), an = (v, max) => Math.max(0, Math.min(max - k, Math.round(Math.max(0, Math.min(1, v)) * max - k / 2))); out.nah = b.crop({ x: an(px, g.width), y: an(py, g.height), width: k, height: k }).resize({ width: Math.min(600, k), quality: 'good' }).toJPEG(82).toString('base64'); }
    return out;
  } finally { inhalt = ''; if (!win.isDestroyed()) win.destroy(); }
}

// Läuft fremder Code wirklich in der Sandbox von Chromium? Ein Fenster steckt dann in einem eigenen Prozessraum und hat zusätzliche Filter
let sandboxAn = null; async function sandbox() {
  if (sandboxAn !== null) return sandboxAn; if (process.platform !== 'linux') return true; const win = new BrowserWindow({ show: false, webPreferences: { session: abgeschottet(), sandbox: true } });
  try { await limit(win.loadURL('about:blank'), 10000); const st = p => fs.readFileSync('/proc/' + p + '/status', 'utf8'), z = (t, n) => (new RegExp('^' + n + ':\\s*(.*)$', 'm').exec(t) || [])[1] || '', ich = st('self'), er = st(win.webContents.getOSProcessId());
    return sandboxAn = z(er, 'NSpid').split(/\s+/).length > z(ich, 'NSpid').split(/\s+/).length && Number(z(er, 'Seccomp_filters')) > Number(z(ich, 'Seccomp_filters')); }
  catch (e) { return false; } finally { if (!win.isDestroyed()) win.destroy(); }
}

app.whenReady().then(() => {
  fs.rmSync(SOCKET, { force: true }); fs.mkdirSync(path.dirname(SOCKET), { recursive: true });
  const s = http.createServer(async (q, a) => {
    const json = x => { a.writeHead(200, { 'content-type': 'application/json' }); a.end(JSON.stringify(x)); };
    try {
      if (q.method === 'GET' && q.url === '/gesund') return json({ ok: true, sandbox: await sandbox() });
      if (q.method !== 'POST') { a.writeHead(404); return a.end(); }
      const roh = await lesen(q);
      if (q.url === '/klein') return json(klein(roh));
      if (q.url === '/stelle') { const x = JSON.parse(roh.toString('utf8')); return json(await nacheinander(() => stelle(x))); }
      if (q.url !== '/pruefen') { a.writeHead(404); return a.end(); }
      const ac = new AbortController(); a.on('close', () => { if (!a.writableEnded) ac.abort(); }); a.writeHead(200, { 'content-type': 'application/x-ndjson' });
      const r = await inspect(roh.toString('utf8'), ac.signal, on => { const { shot, shotKind, ...m } = on; if (Object.keys(m).length) a.write(JSON.stringify({ on: m }) + '\n'); });
      a.end(JSON.stringify({ r }) + '\n');
    } catch (e) { if (!a.headersSent) a.writeHead(500); a.end(); }
  });
  s.requestTimeout = 0; process.umask(0o117); s.listen(SOCKET, () => console.log('Prüfer bereit.'));
});
