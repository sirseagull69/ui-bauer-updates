// Misst Zeit, Tokens und Kosten echter Bauten mit Turbo. Kostet API-Guthaben.
// electron test/messen.js --user-data-dir=<Daten der App mit gespeichertem Schlüssel> --ziel=<Ordner> --hoechstens=<Dollar> [--nur=1,2]
// „Stark“ läuft mit Turbo. „Schnell“ läuft wie im Produkt: normales Tempo, Planung Opus 5.6, Bauen und Ändern Sonnet 5.6.
// Liest den Schlüssel wie die App selbst und schreibt nur Ergebnisse. Grenze der App und --hoechstens gelten beide, geprüft vor jedem Bau und jeder Änderung.
const { app, safeStorage } = require('electron'), path = require('path'), fs = require('fs');
const { createEngine, fuellen } = require('../engine'), { createTurbo } = require('../turbo'), { inspect } = require('../inspector'), { fotos } = require('../fotos'), { einbetten } = require('../schriften');
const arg = n => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : ''; };
const JOBS = [
  ['strong', 'Website für eine kleine Bäckerei im Dorf, mit Öffnungszeiten und Vorbestellung', 'Mach die Öffnungszeiten größer und setz sie weiter nach oben'],
  ['fast', 'Website für einen Tischtennisverein mit Trainingszeiten und Probetraining', 'Füg einen Abschnitt für Jugendtraining am Samstag dazu'],
  ['strong', 'Website für einen Malerbetrieb, der Wohnungen streicht', 'Nimm ruhigere Farben'],
  ['fast', 'Website für einen Friseursalon mit Preisliste', 'Ergänze Kinderhaarschnitt für 15 Euro in der Preisliste'],
  ['strong', 'Website für eine Freiwillige Feuerwehr, die Nachwuchs sucht', 'Die Überschrift soll direkter klingen'],
  ['fast', 'Website für eine Physiotherapie-Praxis', 'Mach den Kontakt oben gut sichtbar'],
  ['strong', 'Website für ein kleines Café mit Frühstückskarte', 'Die Karte soll am Handy besser lesbar sein'],
  ['fast', 'Website für einen Gartenbaubetrieb', 'Weniger Text auf dem ersten Bildschirm'],
  ['strong', 'Website für einen Musikverein mit Konzertterminen', 'Zeig das nächste Konzert ganz groß'],
  ['fast', 'Website für eine Fahrradwerkstatt mit Preisen', 'Füg einen Hinweis auf Leihräder dazu']
];
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const datei = path.join(app.getPath('userData'), 'turbo.bin'), ziel = arg('ziel'), hoechstens = Number(arg('hoechstens')), nur = arg('nur').split(',').filter(Boolean).map(Number);
  if (!ziel || !(hoechstens > 0)) { console.log('Es fehlen --ziel und --hoechstens'); return app.exit(2); }
  const laden = () => { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(datei))); } catch (e) { return null; } };
  const sichern = x => { fs.writeFileSync(datei + '.neu', safeStorage.encryptString(JSON.stringify(x))); fs.renameSync(datei + '.neu', datei); };
  const turbo = createTurbo({ laden, sichern }); if (!turbo.status().verbunden) { console.log('Kein lesbarer Schlüssel gespeichert'); return app.exit(3); }
  fs.mkdirSync(ziel, { recursive: true }); const liste = path.join(ziel, 'messung.json'); let alles = []; try { alles = JSON.parse(fs.readFileSync(liste, 'utf8')); } catch (e) {}
  let summe = 0; const darf = () => { const s = turbo.status(); return summe < hoechstens && s.summe < s.grenze; };
  async function messen(nr, art, mode, o, tun) {
    const schritte = []; let runden = 0; const ac = new AbortController(), t0 = Date.now(); let r = null, fehler = '';
    // Ohne Ersatz über Claude Code: gemessen wird nur, was wirklich über die API lief
    const tb = turbo.bau({ normal: mode === 'fast', ersatz: () => ({ promise: Promise.resolve({ error: 'Turbo ausgefallen' }), kill() {} }), melden: m => { if (m.schritt) schritte.push(m.schritt); } });
    const eng = createEngine({ emit: m => { if (m.stage === 'repair') runden++; }, ask: o => tb.start(o).promise, inspect: (h, on) => inspect(einbetten(h), ac.signal, on), fotos: s => fotos(s, ac.signal), signal: ac.signal });
    try { r = await tun(eng); } catch (e) { fehler = String((e && e.message) || e); }
    ac.abort(); summe += tb.kosten();
    const z = { nr, art, mode, sekunden: Math.round((Date.now() - t0) / 1000), usd: +tb.kosten().toFixed(4), rein: schritte.reduce((a, s) => a + s.rein, 0), raus: schritte.reduce((a, s) => a + s.raus, 0), schritte, grund: tb.grund(), fehler, geklappt: !!r && !tb.grund(), runden, hinweis: (r && r.hint) || '', note: r && r.best.score, maengel: r && r.best.issues };
    alles.push(z); fs.writeFileSync(liste, JSON.stringify(alles, null, 1)); console.log(JSON.stringify(Object.assign({}, z, { schritte: schritte.length })));
    if (r) fs.writeFileSync(path.join(ziel, nr + '-' + art + '.html'), einbetten(fuellen(r.best.html, o.bilder))); return r;
  }
  for (let i = 0; i < JOBS.length; i++) {
    const [mode, ask, wish] = JOBS[i]; if (nur.length && !nur.includes(i + 1)) continue; if (!darf()) { console.log('Grenze erreicht, Schluss'); break; }
    const o = { ask, mode, style: 'auto', device: 'desktop', theme: 'light', fotos: true, recent: [], bilder: [] }, r = await messen(i + 1, 'bau', mode, o, eng => eng.build(o));
    if (r && darf()) await messen(i + 1, 'aendern', mode, o, eng => eng.edit({ ask, wish, html: r.best.html, art: r.art, stil: r.stil, nr: 1, device: 'desktop', theme: 'light', bilder: o.bilder, model: mode === 'fast' ? 'claude-sonnet-5-6' : '' }));
  }
  console.log('Fertig, zusammen ' + summe.toFixed(2) + ' $'); app.exit(0);
}).catch(e => { console.log('Fehler: ' + ((e && e.message) || e)); app.exit(1); });
