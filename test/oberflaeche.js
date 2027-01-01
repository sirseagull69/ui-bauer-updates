// Von Hand, kostet Claude-Kontingent: baut in der echten Oberfläche einen Auftrag, ändert ihn und macht dabei Bilder.
// electron test/oberflaeche.js : Umgebung ZIEL = Ordner für Bilder und bericht.json, AUFTRAG, AENDERUNG, BILDER (Dateien mit | dazwischen, kommen zum Auftrag dazu). Eigene Daten, die installierte App bleibt unberührt
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), os = require('os');
const ziel = process.env.ZIEL || path.join(os.tmpdir(), 'gnista-oberflaeche'), daten = fs.mkdtempSync(path.join(os.tmpdir(), 'gnista-ui-')); fs.mkdirSync(ziel, { recursive: true }); app.setPath('userData', daten);
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); app.commandLine.appendSwitch('disable-backgrounding-occluded-windows'); app.commandLine.appendSwitch('disable-renderer-backgrounding'); // sonst zeigen die Bilder bei verdecktem Fenster den vorigen Stand
app.setAppPath(path.join(__dirname, '..')); require('../main.js');
// ANTWORT = Nummer der Antwort, die auf jede Rückfrage geklickt wird (0 ist die vorgewählte). SPAET=1 antwortet erst, wenn die Entwürfe schon entstehen, DICHT=1 macht beim Nachbessern alle 5 Sekunden ein Bild
const AUFTRAG = process.env.AUFTRAG || 'Website für eine Fahrradwerkstatt in Leipzig, die zeigt, wie lange eine Reparatur gerade dauert', AENDERUNG = process.env.AENDERUNG || 'Mach die Überschrift kürzer';
const warte = ms => new Promise(r => setTimeout(r, ms)), B = { fehler: [], schritte: [] }, t0 = Date.now(), s = () => Math.round((Date.now() - t0) / 1000);
app.whenReady().then(async () => {
  let w; while (!(w = BrowserWindow.getAllWindows()[0])) await warte(200); const c = w.webContents, js = x => c.executeJavaScript(x, true);
  c.on('console-message', e => { if (e.level === 'error') B.fehler.push(String(e.message).slice(0, 300)); }); c.on('render-process-gone', (e, d) => B.fehler.push('Oberfläche weg: ' + d.reason));
  const bild = async n => { fs.writeFileSync(path.join(ziel, n + '.png'), (await c.capturePage()).toPNG()); B.schritte.push(s() + ' s ' + n); console.log(s(), n); };
  // Bilder eines verdeckten Fensters können den vorigen Stand der Vorschau zeigen. Deshalb auch in der Vorschau selbst messen: Bilder je Sekunde, Rahmen, Schild
  const innen = async n => { const l = await Promise.all(c.mainFrame.framesInSubtree.slice(1).map(f => Promise.race([warte(1500).then(() => null), f.executeJavaScript(`new Promise(r=>{let n=0;const l=()=>{n++;requestAnimationFrame(l)};l();setTimeout(()=>{const q=[...document.documentElement.children].filter(e=>e.style&&e.style.zIndex==='2147483645'),o=e=>e?+getComputedStyle(e).opacity:0;r(innerWidth>20&&document.body&&document.body.childNodes.length?{bps:n*2,rahmen:o(q[0]),schild:o(q[1]),text:q[1]?q[1].textContent:''}:null)},500)})`).catch(() => null)]))); (B.vorschau = B.vorschau || []).push([n].concat(l.filter(Boolean))); };
  const tempo = () => js('new Promise(f=>{let n=0,z=0,lang=0;const a=performance.now(),l=j=>{if(z)lang=Math.max(lang,j-z);z=j;n++;j-a<3000?requestAnimationFrame(l):f({bilder:Math.round(n/3),laengste:Math.round(lang)})};requestAnimationFrame(l)})');
  const tippen = t => js(`$('ask').value=${JSON.stringify(t)};$('ask').dispatchEvent(new Event('input',{bubbles:true}))`);
  const fertig = async (name, max) => { let alt = '', n = 0; for (const bis = Date.now() + max; Date.now() < bis; await warte(1000)) { const [p, t, b] = await js(`[phase,$('titel').textContent,!!busy]`); if (!b) return p; if (process.env.ANTWORT && await js(`!$('rueck').hidden` + (process.env.SPAET ? '&&rows.length>0' : ''))) { await bild(name + '-frage-' + n); B.fragen = (B.fragen || []).concat(await js(`(()=>{const k=$('rueck').querySelectorAll('div button'),t=$('rueck').textContent;k[Math.min(${Number(process.env.ANTWORT)},k.length-2)].click();return t})()`)); } if (t !== alt || n++ % (process.env.DICHT && await js('pstep===4||editing&&pstep===2') ? 5 : 25) === 4) { alt = t; await warte(1500); if (await js('!!busy')) { const n = name + '-' + String(s()).padStart(3, '0'); await bild(n); if (process.env.DICHT && await js('pstep===4||editing')) await innen(n); } } } B.fehler.push(name + ': Zeit abgelaufen'); return 'zu lang'; };
  try {
    w.maximize(); w.show(); await warte(4000); B.fenster = await js('[innerWidth,innerHeight,devicePixelRatio]'); await bild('1-start');
    const BILDER = (process.env.BILDER || '').split('|').filter(Boolean).map(f => [path.basename(f), 'image/' + path.extname(f).slice(1).toLowerCase().replace('jpg', 'jpeg'), fs.readFileSync(f).toString('base64')]);
    if (BILDER.length) B.bilder = await js(`(async l=>{await bilderDazu(l.map(([n,t,d])=>new File([Uint8Array.from(atob(d),c=>c.charCodeAt(0))],n,{type:t})));return neu.length})(${JSON.stringify(BILDER)})`);
    await tippen(AUFTRAG); await warte(700); B.tempoTippen = await tempo(); await bild('1-start-tippen');
    await js(`$('f').requestSubmit()`); await warte(8000); B.tempoBauen = await tempo(); B.bau = await fertig('2-bau', 15 * 60e3); await warte(3500); await bild('3-ergebnis');
    B.sekundenBau = s(); B.eintrag = await js(`(b=>({weiter:b.weiter,nachgefragt:b.nachgefragt,zeiten:b.zeiten,maengel:b.issues}))(build()||{})`); fs.writeFileSync(path.join(ziel, 'bau.html'), await js(`(build()||{}).html||''`)); B.meldung = await js(`$('msg').textContent`); B.mass = await js(`(r=>[Math.round(r.width),Math.round(r.height)])($('frame').getBoundingClientRect())`); B.ueberlauf = await js('document.documentElement.scrollWidth-innerWidth');
    if (B.bau !== 'done') B.fehler.push('Bau endet mit ' + B.bau + ': ' + await js(`$('note').textContent`));
    if (B.bau === 'done') { await tippen(AENDERUNG); await js(`$('f').requestSubmit()`); await warte(2000); B.aenderung = await fertig('4-aenderung', 8 * 60e3); await warte(3500); await bild('5-geaendert');
      await js(`D.set.aussehen='dark';aussehen()`); await warte(1500); await bild('6-dunkel'); }
  } catch (e) { B.fehler.push(String(e && e.stack || e)); }
  fs.writeFileSync(path.join(ziel, 'bericht.json'), JSON.stringify(B, null, 1)); console.log(JSON.stringify(B, null, 1)); app.exit(B.fehler.length ? 1 : 0);
});
