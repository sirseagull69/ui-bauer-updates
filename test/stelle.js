// xvfb-run electron test/stelle.js : klickt in der echten Oberfläche mit echten Mausereignissen auf Stellen der Vorschau.
// Mit eigenen Seiten: LAUF = JSON [{name, datei, ask, art, klicks:[[x, y]] als Anteil der Vorschau, wunsch}], ZIEL = Ordner für Bilder und Ergebnis.
// Ein Wunsch gilt der zuletzt geklickten Stelle und läuft mit echtem Claude Code.
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), os = require('os'), Z = process.env.ZIEL || fs.mkdtempSync(path.join(os.tmpdir(), 'gnista-stelle-'));
delete process.env.ANTHROPIC_API_KEY; fs.mkdirSync(Z, { recursive: true }); app.setAppPath(path.join(__dirname, '..')); app.setPath('userData', path.join(Z, 'testdaten')); app.on('ready', () => setTimeout(() => los().catch(e => { console.log('ABSTURZ', e.stack || e); app.exit(1); }), 2500)); require('../main.js');
const warte = ms => new Promise(r => setTimeout(r, ms)), PUNKT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SEITE = `<!DOCTYPE html><html><head><style>*{margin:0;box-sizing:border-box}body{height:1600px;background:#fff;font:20px sans-serif}
.a{position:absolute}#vor{inset:0;height:100vh;width:100%;z-index:1}#titel{left:40px;top:20px;font-size:60px}#zu{left:40px;top:120px;width:200px;height:50px}#karte{left:300px;top:120px;width:300px;height:140px;background:#eee}#schleier{inset:0;opacity:0;background:#f00;z-index:9;pointer-events:none}
#zeichen{left:640px;top:120px;width:400px;height:300px;z-index:2}#knopf{left:40px;top:200px;height:50px;width:200px;z-index:3}ul{left:40px;top:300px;width:200px;padding:0;list-style:none}li{height:40px;background:#dde;margin:4px 0}#bild{left:300px;top:300px;width:200px;height:120px;z-index:2}dialog{margin:auto;width:300px;height:200px}</style></head><body>
<h1 class="a" id="titel">Schäl mich</h1><canvas class="a" id="vor"></canvas><button class="a" id="zu" disabled>Gesperrt</button><div class="a" id="karte"><p>Kartentext</p></div><canvas class="a" id="zeichen" width="400" height="300"></canvas><button class="a" id="knopf"><svg width="20" height="20"><path d="M0 0h20v20H0z"/></svg> Los</button><ul class="a"><li>Eins</li><li>Zwei</li><li>Drei</li></ul><img class="a" id="bild" src="bild-1.webp" alt="Foto"><div class="a" id="schleier"></div><dialog><p>Im Dialog</p></dialog>
<script>document.getElementById('vor').getContext('webgl');const g=document.getElementById('zeichen').getContext('2d');g.fillStyle='#fc0';g.fillRect(0,0,400,300);window.n=0;['pointerdown','click','mousemove'].forEach(t=>addEventListener(t,()=>n++));</script></body></html>`;
async function los() {
  const w = BrowserWindow.getAllWindows().find(x => /index\.html/.test(x.webContents.getURL())), c = w.webContents, js = x => c.executeJavaScript(x), alle = []; w.setContentSize(1720, 1080); await warte(500); let schlecht = 0;
  c.debugger.attach('1.3'); // sendInputEvent erreicht die abgeschottete Vorschau nicht
  c.on('console-message', e => { if (e.level === 'error') { console.log('FEHLER ' + e.message.slice(0, 300)); if (!process.env.LAUF) schlecht++; } });
  const foto = async n => fs.writeFileSync(path.join(Z, n + '.png'), (await c.capturePage()).toPNG());
  const zeige = async (html, ask, art) => { await js(`BILD.set('t',{id:'t',name:'t',w:1,h:1,voll:'data:image/png;base64,${PUNKT}',klein:'data:image/png;base64,${PUNKT}'});D.builds.unshift({id:Date.now().toString(36),nr:1,name:'Test',art:${JSON.stringify(art || 'website')},ask:${JSON.stringify(ask || 'x')},html:${JSON.stringify(html)},bilder:/bild-1/.test(${JSON.stringify(html)})?['t']:[],checks:{},issues:[],score:90});cur=D.builds[0].id;phase='done';location.hash='bauen';render(true);0`); await warte(2500); };
  const innen = x => c.mainFrame.framesInSubtree.find(f => f !== c.mainFrame && f.parent === c.mainFrame).executeJavaScript(x);
  // fx, fy: Anteil der Vorschau; mit px: Punkt in der Seite selbst
  const klick = async (x, y, px) => { const r = await js(`(r=>({x:r.left,y:r.top,w:r.width,h:r.height,s:r.width/$('pv').offsetWidth}))($('pv').getBoundingClientRect())`), X = Math.round(r.x + (px ? x * r.s : x * r.w)), Y = Math.round(r.y + (px ? y * r.s : y * r.h));
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await c.debugger.sendCommand('Input.dispatchMouseEvent', { type, x: X, y: Y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }); await warte(500);
    return js(`(async()=>{if(stelle)await stelle.warte;return stelle&&{name:stelle.name,pfad:stelle.pfad,html:stelle.html,punkt:stelle.punkt,ganz:stelle.bild&&stelle.bild.ganz,nah:stelle.bild&&stelle.bild.nah}})()`); };
  const an = async () => { if (!await js('zeigt')) await js(`$('zeigen').click()`); await warte(150); };
  if (!process.env.LAUF) {
    const ok = (n, v, x) => { console.log((v ? 'ok   ' : 'FEHLT ') + n + (v ? '' : ' ' + JSON.stringify(x, (k, v) => typeof v === 'string' ? v.slice(0, 200) : v))); if (!v) schlecht++; }; let s;
    await zeige(SEITE); await an(); const ist = (s, id) => !!s && s.pfad.split(' > ').pop().includes(id);
    s = await klick(150, 60, 1); ok('Überschrift hinter durchsichtiger Zeichnung', ist(s, '#titel') && !s.punkt, s); ok('Foto dabei, ohne Ausschnitt', s && s.ganz && !s.nah, s);
    s = await klick(1100, 60, 1); ok('leere Zeichenfläche: Punkt statt alles', ist(s, '#vor') && s.punkt && s.punkt.male && !!s.nah, s);
    { const m = await innen(`(r=>r.width)(document.querySelector('[popover=manual]').getBoundingClientRect())`); ok('Marke ist klein', m > 20 && m < 160, m); }
    s = await klick(100, 145, 1); ok('gesperrter Knopf', ist(s, '#zu'), s);
    s = await klick(500, 240, 1); ok('Karte', ist(s, '#karte') && !s.punkt, s); s = await klick(330, 133, 1); ok('Text in der Karte', /p$/.test(s && s.pfad), s);
    s = await klick(740, 270, 1); ok('Zeichnung: Punkt im Element', ist(s, '#zeichen') && s.punkt && Math.abs(s.punkt.x - .25) < .02 && Math.abs(s.punkt.y - .5) < .02, s);
    s = await klick(118, 225, 1); ok('Zeichen im Knopf ist der Knopf', ist(s, '#knopf'), s);
    s = await klick(200, 365, 1); ok('welches von mehreren', /li \(2\. von 3\)$/.test(s && s.pfad), s);
    s = await klick(400, 360, 1); ok('Bild heißt wie im Code', ist(s, '#bild') && s.html.includes('bild-1.webp'), s);
    ok('die Seite merkt nichts von den Klicks', await innen('n') === 0); ok('noch an, anderer Klick wählt neu', await js('zeigt'));
    await innen(`document.querySelector('dialog').showModal();0`); await js(`$('pv').offsetWidth`); { const m = await js(`[$('pv').offsetWidth/2,$('pv').offsetHeight/2]`); s = await klick(m[0] - 100, m[1] - 75, 1); ok('im offenen Dialog', /dialog.* > p$/.test(s && s.pfad), s); }
    await js(`$('zeigen').click()`); await warte(200); ok('beendet', await js('!zeigt&&!stelle&&!$("ort").firstChild') && !await innen(`document.querySelector('[popover=manual]')`)); await innen(`document.querySelector('dialog').close();0`);
    await klick(1100, 60, 1); ok('danach geht die Seite wieder', await innen('n') > 0);
  } else for (const l of JSON.parse(fs.readFileSync(process.env.LAUF, 'utf8'))) { const e = { name: l.name, klicks: [] }; alle.push(e); await zeige(fs.readFileSync(path.resolve(path.dirname(process.env.LAUF), l.datei), 'utf8'), l.ask, l.art); if (l.vorher) { await innen(l.vorher + ';0'); await warte(800); }
    await foto(l.name + '-0'); let i = 0; for (const k of l.klicks) { await an(); const s = await klick(...k); await foto(l.name + '-' + ++i); if (s && s.nah) fs.writeFileSync(path.join(Z, l.name + '-' + i + '-nah.jpg'), Buffer.from(s.nah, 'base64')); if (s) { s.ganz = !!s.ganz; s.nah = !!s.nah; } e.klicks.push(s); console.log(l.name, i, JSON.stringify(s && { name: s.name, pfad: s.pfad, html: s.html.slice(0, 90), punkt: s.punkt })); }
    if (l.wunsch) { const alt = await js('build().html'), t = Date.now(); js(`run(${JSON.stringify(l.wunsch)},true);0`); do await warte(1000); while (await js('!!busy') && Date.now() - t < 9e5); await warte(3000); const neu = await js('build().html'); Object.assign(e, { wunsch: l.wunsch, sek: Math.round((Date.now() - t) / 1000), geaendert: neu !== alt, meldung: await js(`$('msg').textContent`), maengel: await js('build().issues') });
      fs.writeFileSync(path.join(Z, l.name + '-alt.html'), alt); fs.writeFileSync(path.join(Z, l.name + '-neu.html'), neu); if (l.vorher) { await innen(l.vorher + ';0').catch(() => {}); await warte(800); } await foto(l.name + '-danach'); console.log(l.name, 'fertig', e.sek + 's', e.geaendert, e.meldung); }
    fs.writeFileSync(path.join(Z, 'ergebnis.json'), JSON.stringify(alle, null, 1)); }
  console.log(schlecht ? schlecht + ' Fehler' : 'Alles in Ordnung'); app.exit(schlecht ? 1 : 0);
}
