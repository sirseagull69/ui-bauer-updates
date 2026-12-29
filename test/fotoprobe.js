// Vorübergehend: Welche Aufnahme bringt stillstehende Zeichenflächen auch im Handyformat und weiter unten aufs Foto?
const { app, BrowserWindow, nativeImage } = require('electron'), fs = require('fs'), path = require('path'), D = process.env.SEITEN, Z = process.env.ZIEL; fs.mkdirSync(Z, { recursive: true });
app.on('window-all-closed', () => {}); const warte = ms => new Promise(r => setTimeout(r, ms)), lim = (p, ms) => Promise.race([p, warte(ms).then(() => { throw new Error('timeout'); })]);
const detail = im => { const { width: w, height: h } = im.getSize(), p = im.toBitmap(); let n = 0, m = 0; for (let y = h * .3 | 0; y < h * .8; y += 2) for (let x = w * .1 | 0; x < w * .9 - 8; x += 2) { const a = (y * w + x) * 4, c = a + 32; m++; if (Math.abs(p[a] - p[c]) + Math.abs(p[a + 1] - p[c + 1]) + Math.abs(p[a + 2] - p[c + 2]) > 24) n++; } return w + 'x' + h + ':' + Math.round(n / m * 1000) / 10; };
const unten = '<!DOCTYPE html><meta name="viewport" content="width=device-width"><body style="margin:0;background:#fd5"><div style="height:2000px"></div><canvas id="c" width="380" height="1200" style="display:block"></canvas><div style="height:900px"></div><script>const x=c.getContext("2d");for(let i=0;i<60;i++){x.fillStyle=i%2?"#00f":"#f00";x.fillRect(i*20,0,20,1200)}</script>';
app.whenReady().then(async () => {
  const S = Object.fromEntries(fs.readdirSync(D).filter(f => /\.html$/.test(f)).map(f => [f, fs.readFileSync(path.join(D, f), 'utf8')])); S['unten.html'] = unten; const tmp = path.join(Z, 'seite.html');
  for (const f in S) for (const fenster of [0, 1]) { const w = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { sandbox: true, offscreen: true, backgroundThrottling: false } }), c = w.webContents, r = [];
    try { fs.writeFileSync(tmp, S[f]); await c.loadURL('about:blank'); c.debugger.attach('1.3'); const cdp = (m, p) => lim(c.debugger.sendCommand(m, p), 8000);
      for (const [W, H, mobile] of [[1280, 800, false], [390, 844, true]]) { if (fenster) w.setContentSize(W, H);
        await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile }); await lim(c.loadFile(tmp), 15000); await warte(400); if (f === 'unten.html') await c.executeJavaScript('scrollTo(0,2100)'); await warte(150);
        const y = await c.executeJavaScript('scrollY'), bild = async (n, p) => { try { const im = p === 'cp' ? await lim(c.capturePage(), 8000) : nativeImage.createFromBuffer(Buffer.from((await cdp('Page.captureScreenshot', Object.assign({ format: 'png' }, p))).data, 'base64')); fs.writeFileSync(path.join(Z, f.replace('.html', '') + '-' + W + '-fenster' + fenster + '-' + n + '.jpg'), im.toJPEG(75)); r.push(n + ' ' + detail(im)); } catch (e) { r.push(n + ' ' + e.message); } };
        r.push('[' + W + ' innen ' + await c.executeJavaScript('innerWidth+"x"+innerHeight') + ']'); await bild('ohneClip', {}); await bild('capturePage', 'cp'); await bild('clip', { clip: { x: 0, y, width: W, height: H, scale: 1 } }); await bild('ohneClipDanach', {}); }
    } catch (e) { r.push('FEHLER ' + e.message); } console.log(f, 'fenster' + fenster, r.join(' ')); w.destroy(); }
  fs.unlinkSync(tmp); app.exit(0);
});
