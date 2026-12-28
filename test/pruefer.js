// xvfb-run electron test/pruefer.js
const { app, nativeImage } = require('electron'), { inspect } = require('../inspector'), S = require('./seiten'), fs = require('fs');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  let bad = 0; const ok = (n, v) => { console.log((v ? 'ok   ' : 'FEHLT ') + n); if (!v) bad++; };
  for (const k of process.env.NUR ? process.env.NUR.split(',') : ['gut', 'neubau', 'dicht', 'schlecht', 'ueberlappt', 'formular', 'gequetscht', 'halb', 'stur', 'feld', 'treppe', 'lang', 'haengt']) {
    const t = Date.now(), r = await inspect(S[k]); console.log('\n' + k, r.score, JSON.stringify(r.checks), (Date.now() - t) + 'ms'); r.issues.forEach(i => console.log('   ', i.hard ? '!' : '-', i.text));
    if (process.env.SHOTS) r.shots.forEach(s => fs.writeFileSync(process.env.SHOTS + '/' + k + '-' + s.kind + '.jpg', Buffer.from(s.data, 'base64')));
    const has = x => r.issues.some(i => i.k === x);
    if (k === 'gut') { ok('keine Mängel', !r.issues.length); ok('3 Klicks inkl. Dialog', r.checks.klicks === 3); ok('3 Bilder, eins je Bildschirm', r.shots.length === 3); }
    if (k === 'dicht') ok('dicht', has('dicht'));
    if (k === 'neubau') { ok('5 Klicks trotz Neuaufbau', r.checks.klicks === 5); ok('neubau sauber', !r.issues.length); }
    if (k === 'schlecht') ['breit', 'kontrast', 'klein', 'tippen', 'tot', 'js', 'netz', 'weg'].forEach(x => ok(x, has(x)));
    if (k === 'schlecht') ok('dunkler Kontrast', r.issues.some(i => /^Dunkel/.test(i.text)));
    if (k === 'ueberlappt') ok('Überlappung', has('ueberlappt') && /29\. Dezember/.test(JSON.stringify(r.issues)) && /18:30/.test(JSON.stringify(r.issues)));
    if (k === 'gequetscht') { ok('ragt heraus', has('raus')); }
    if (k === 'feld') { ok('Spielfeld geklickt', r.checks.klicks === 9); ok('Fehler im Feld gefunden', has('js')); ok('nicht als tot gemeldet', !has('tot')); }
    if (k === 'stur') ok('Thema überschrieben', has('thema'));
    if (k === 'halb') { ok('halb leer', has('halbleer')); ok('nichts ragt heraus', !has('raus')); }
    if (k === 'formular') ok('Formular ausgefüllt abgeschickt', has('js'));
    if (k === 'treppe') { ok('Treppe erkannt', r.issues.filter(i => i.k === 'treppe').length >= 1 && /Gespräch/.test(JSON.stringify(r.issues))); ok('ganze Seite fotografiert', r.shots.filter(s => s.kind === 'desktop').length >= 4); ok('Überschriften gemessen', r.checks.dichte.h1 === 30 && r.checks.dichte.h2 === 34); }
    if (k === 'lang') { ok('Sprungmenü ist kein Mangel, Speicher gesperrt', !r.issues.length && r.checks.klicks === 3);
      // Mittlere Farbe je Desktop-Foto: weiter unten muss man die Abschnitte sehen, voll eingeblendet
      const farbe = s => { const im = nativeImage.createFromBuffer(Buffer.from(s.data, 'base64')), g = im.getSize(), b = im.toBitmap(), i = (Math.round(g.height * .9) * g.width + Math.round(g.width * .9)) * 4; return [b[i + 2], b[i + 1], b[i]].map(v => Math.round(v / 32)).join(); };
      const f = r.shots.filter(s => s.kind === 'desktop').map(farbe); console.log('    ', f.join(' | ')); ok('Fotos zeigen die gescrollte Stelle', ['5,0,0', '0,3,0', '0,0,5', '3,0,3'].every(x => f.includes(x))); }
    if (k === 'haengt') ok('haengt', has('haengt'));
  }
  for (const f of process.argv.slice(2).filter(f => /\.html$/.test(f))) { const r = await inspect(fs.readFileSync(f, 'utf8')); console.log('\n' + f, r.score); r.issues.forEach(i => console.log('   ', i.hard ? '!' : '-', i.text)); }
  const drei = await Promise.all([S.gut, S.neubau, S.gut].map(h => inspect(h))); ok('Drei gleichzeitig, alle sauber', drei.every(r => !r.issues.length) && drei[1].checks.klicks === 5);
  const ab = new AbortController(); ab.abort(); ok('Abgebrochene Prüfung startet nicht', await inspect(S.gut, ab.signal).then(() => false, e => !!e.aborted));
  app.exit(bad ? 1 : 0);
});
