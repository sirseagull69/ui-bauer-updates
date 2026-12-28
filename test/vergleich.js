// electron test/vergleich.js <Zielordner> – baut dieselben Aufträge mit echtem Claude einmal nach den alten und einmal nach den freien Regeln.
// Umgebung: AUFTRAEGE (mit | getrennt), VARIANTEN (alt,neu), NAME (Vorsilbe der Dateien), MODUS (strong oder fast), WUNSCH (ändert die fertige Seite danach einmal), MODELL (leer = wie in der App: Opus, bei „Schnell“ baut Sonnet).
// Verbraucht Kontingent (je Auftrag etwa 12 bis 18 Anfragen). Nur von Hand starten, gehört nicht zu npm test.
const { app } = require('electron'), fs = require('fs'), path = require('path'), os = require('os');
const { createEngine, SYSTEM, fuellen } = require('../engine'), { inspect } = require('../inspector'), { fotos } = require('../fotos'), { runClaude } = require('../runner'), { einbetten } = require('../schriften');
const AUFTRAEGE = (process.env.AUFTRAG_DATEI ? [fs.readFileSync(process.env.AUFTRAG_DATEI, 'utf8').trim()] : process.env.AUFTRAEGE ? process.env.AUFTRAEGE.split('|') : ['Website für eine kleine Bäckerei in Köln-Ehrenfeld', 'website für softwareentwickler im glas lock', 'Seite für einen Tischtennisverein mit Trainingszeiten']);
const ziel = path.resolve(process.argv.slice(2).find(a => !/^-/.test(a) && !/vergleich\.js$/.test(a) && a !== '.') || 'vergleich-ergebnis'), model = process.env.MODELL || '', modus = process.env.MODUS === 'fast' ? 'fast' : 'strong';
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  fs.mkdirSync(ziel, { recursive: true }); const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gnista-')), sysFile = path.join(work, 'system.txt'); fs.writeFileSync(sysFile, SYSTEM, 'utf8');
  const zeilen = [], t0 = Date.now(), min = t => ((Date.now() - t) / 60000).toFixed(1);
  async function bau(nr, auftrag, frei) {
    const name = 'auftrag' + nr + '-' + (frei ? 'neu' : 'alt'), t = Date.now(); let anfragen = 0;
    const ask = async o => { anfragen++; return runClaude(Object.assign({ model, sysFile, cwd: work }, o)).promise; };
    const eng = createEngine({ ask, inspect: (h, on) => inspect(einbetten(h), null, on), fotos: s => fotos(s), emit: m => { if (/^(plan|fotosuche|fotos|draft|judge|picked|repair|done)$/.test(m.stage)) console.log(min(t0) + ' min  ' + name + ': ' + m.stage + (m.why ? ' – ' + m.why : '') + (m.suchen ? ' – ' + m.suchen.join(', ') + (m.funde ? ' (' + m.funde.length + ' Funde)' : '') : '') + (m.bilder ? ' – ' + m.bilder.length + ' gewählt' : '')); } });
    try {
      const o = { ask: auftrag, device: 'desktop', mode: modus, style: 'auto', fotos: true, frei, model }, r = await eng.build(o), html = einbetten(fuellen(r.best.html, o.bilder));
      fs.writeFileSync(path.join(ziel, name + '.html'), html, 'utf8');
      const rep = await inspect(html); rep.shots.forEach((s, i) => fs.writeFileSync(path.join(ziel, name + '-' + s.kind + '-' + i + '.jpg'), Buffer.from(s.data, 'base64')));
      zeilen.push({ name, auftrag, frei, punkte: r.best.score, grund: r.best.why, maengel: r.best.issues, stil: r.stil, masse: r.masse || null, andere: r.others.map(x => x.name + ' ' + x.score), anfragen, minuten: Number(min(t)), zeichen: r.best.html.length, modus, fotos: (o.bilder || []).map(b => b.von || b.url || b.name || '').slice(0, 8), bilderImCode: (r.best.html.match(/bild-\d+\.webp/g) || []).length });
      // WUNSCH: die fertige Seite danach einmal ändern, wie über „Ändern“ in der App
      if (process.env.WUNSCH) { const t2 = Date.now(), vor = anfragen, e = await eng.edit({ ask: auftrag, wish: process.env.WUNSCH, html: r.best.html, art: r.art, stil: r.stil, bilder: o.bilder, device: 'desktop', frei, model, nr: 1 }), h2 = einbetten(fuellen(e.best.html, o.bilder));
        fs.writeFileSync(path.join(ziel, name + '-geaendert.html'), h2, 'utf8'); const rep2 = await inspect(h2); rep2.shots.forEach((s, i) => fs.writeFileSync(path.join(ziel, name + '-geaendert-' + s.kind + '-' + i + '.jpg'), Buffer.from(s.data, 'base64')));
        Object.assign(zeilen[zeilen.length - 1], { aendern: { wunsch: process.env.WUNSCH, minuten: Number(min(t2)), anfragen: anfragen - vor, punkte: e.best.score, maengel: e.best.issues, zeichenVorher: r.best.html.length, zeichenNachher: e.best.html.length } }); }
    } catch (e) { zeilen.push({ name, auftrag, frei, fehler: (e && e.message) || String(e), anfragen, minuten: Number(min(t)) }); console.log(name + ' FEHLER: ' + ((e && e.message) || e)); }
    fs.writeFileSync(path.join(ziel, 'ergebnis.json'), JSON.stringify(zeilen, null, 1), 'utf8');
  }
  // alt und neu eines Auftrags gleichzeitig, die Aufträge nacheinander
  for (let i = 0; i < AUFTRAEGE.length; i++) await Promise.all((process.env.VARIANTEN || 'alt,neu').split(',').map(x => bau((process.env.NAME || '') + (i + 1), AUFTRAEGE[i], x === 'neu')));
  console.log('Fertig nach ' + min(t0) + ' min: ' + ziel); app.exit(0);
});
