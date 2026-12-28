// node test/ablauf.js – prüft den Ablauf mit Testantworten
const assert = require('assert'), { createEngine, applyPatches, kurz } = require('../engine');
const H = t => '<!DOCTYPE html><html><head></head><body><p>' + t + '</p></body></html>';
const rep = (score, issues = []) => ({ score, issues, shots: [{ kind: 'desktop', label: 'Desktop', data: 'x' }], checks: { klicks: 1 } });
const PLAN = n => JSON.stringify({ titel: 'T', richtungen: ['A', 'B', 'C'].slice(0, n).map(name => ({ name })) });
const kind = i => /^Plane/.test(i) ? 'plan' : /^Baue/.test(i) ? 'draft' : /Design-Direktor\. Bewerte/.test(i) ? 'judge' : /^Bessere/.test(i) ? 'repair' : /^Ändere/.test(i) ? 'edit' : /bricht mitten/.test(i) ? 'more' : 'other';
function rig(h, insp) { const log = []; return { log, eng: createEngine({ ask: async o => { const k = kind(o.input); log.push(k); const v = await h[k](o, log.filter(x => x === k).length); return typeof v === 'string' ? { text: v } : v; }, inspect: async x => insp(x) }) }; }
const J = (...p) => JSON.stringify({ entwuerfe: p.map(([nr, punkte, fehler]) => ({ nr, punkte, grund: 'g', fehler: fehler || [] })) });
(async () => {
  assert.equal(applyPatches('a b c', '<<<<<<< SUCHEN\nb\n=======\n$& X\n>>>>>>> ERSETZEN').html, 'a $& X c');
  assert.equal(applyPatches('a b b', '<<<<<<< SUCHEN\nb\n=======\nX\n>>>>>>> ERSETZEN').ok, false);
  assert.equal(applyPatches('a b c', '<<<<<<< SUCHEN\nb\n=======\n>>>>>>> ERSETZEN').ok, true, 'Löschen');
  // Leerraum darf abweichen, Unpassendes kommt zurück, der Rest gilt
  let ap = applyPatches('x {\n  a: 1;\n}\ny', '<<<<<<< SUCHEN\nx { a: 1; }\n=======\nz\n>>>>>>> ERSETZEN\n<<<<<<< SUCHEN\nfehlt\n=======\nq\n>>>>>>> ERSETZEN'); assert.equal(ap.html, 'z\ny'); assert.equal(ap.missed.length, 1); assert.equal(ap.ok, false);
  // Unpassende Stelle: kurze Nachfrage statt ganzer Seite
  { const g = rig({ edit: () => '<<<<<<< SUCHEN\n<p>alt</p>\n=======\n<p>neu</p>\n>>>>>>> ERSETZEN\n<<<<<<< SUCHEN\n<i>\n=======\n<b>\n>>>>>>> ERSETZEN', other: () => '<<<<<<< SUCHEN\n<head>\n=======\n<head><title>t</title>\n>>>>>>> ERSETZEN' }, () => rep(100));
    const x = await g.eng.edit({ ask: 'x', wish: 'y', html: H('alt') }); assert.ok(x.best.html.includes('<p>neu</p>') && x.best.html.includes('<title>')); assert.deepEqual(g.log, ['edit', 'other']); }
  { const k = require('../runner').klartext; assert.match(k('You\'ve hit your limit · resets 3pm (Europe/Berlin)'), /aufgebraucht.*3pm/); assert.match(k('Claude AI usage limit reached|1799999999'), /aufgebraucht/); assert.match(k('API Error: 529 overloaded_error'), /überlastet/); assert.match(k('Please run /login'), /abgelaufen/); assert.equal(k('irgendwas'), 'irgendwas'); }
  // Eigene Bilder: werden mitgeschickt, zum Prüfen eingesetzt, Fehlendes ist ein Mangel. Der Code behält die kurzen Namen.
  { const bilder = [{ name: 'Logo', w: 10, h: 10, type: 'image/webp', data: 'QUJD', neu: true }], gesehen = []; let bilderBeiEntwurf = 0;
    const g = rig({ plan: () => PLAN(1), draft: o => { bilderBeiEntwurf = (o.images || []).length; assert.match(o.input, /bild-1\.webp \(„Logo“/); return H('ohne'); }, repair: () => '<<<<<<< SUCHEN\n<p>ohne</p>\n=======\n<img src="bild-1.webp">\n>>>>>>> ERSETZEN' }, h => { gesehen.push(h); return rep(100); });
    const x = await g.eng.build({ ask: 'x', mode: 'fast', bilder }); assert.equal(bilderBeiEntwurf, 1); assert.ok(x.best.html.includes('src="bild-1.webp"')); assert.ok(gesehen.pop().includes('src="data:image/webp;base64,QUJD"')); assert.deepEqual(x.best.issues, []); }
  { let txt = ''; const g = rig({ edit: o => { txt = o.input; return '<<<<<<< SUCHEN\n<p>alt</p>\n=======\n<p>neu</p>\n>>>>>>> ERSETZEN'; } }, () => rep(100)); await g.eng.edit({ ask: 'x', wish: 'y', html: H('alt'), stelle: { pfad: 'main > p', html: '<p>alt</p>' } }); assert.match(txt, /genau diese Stelle/); assert.match(txt, /main > p/); }
  // Planung zeigt sich beim Schreiben, Fotos kommen dazu, Website-Regeln greifen
  { const { teilPlan, stand } = require('../engine'); const x = teilPlan('{"verstanden":"Eine \\"Seite\\"","titel":"T","art":"website","nutzer":"Für Paten","weglassen":["Kalender","Filter"],"richtungen":[{"name":"Weit","farben":"#AABBCC'); assert.equal(x.art, 'website'); assert.equal(x.verstanden, 'Eine "Seite"'); assert.deepEqual(x.weglassen, ['Kalender', 'Filter']); assert.deepEqual(x.namen, ['Weit']); assert.deepEqual(x.farben, ['#aabbcc']);
    assert.match(stand('<html><head>'), /Farben/); assert.equal(stand('<body><h1>Hallo <b>Welt</b></h1><p>'), 'Baut „Hallo Welt“'); assert.match(stand('<body><h1>x</h1><script>let a'), /bedienbar/);
    const foto = { name: 'x', w: 9, h: 9, type: 'image/jpeg', data: 'QUJD', voll: 'data:v', suche: 'ape' }; let gefragt = 0, bilderDa = 0; const ev = [];
    const eng = createEngine({ emit: m => ev.push(m), fotos: async s => { assert.deepEqual(s, ['ape']); return [foto, foto]; }, inspect: async () => Object.assign(rep(100), { checks: { klicks: 1, dichte: { woerter: 200, knoepfe: 3, groessen: 3 } } }), ask: async o => { if (/^Plane/.test(o.input)) return { text: '{"stil":"Mattglas","art":"website","fotos":["ape"],"richtungen":[{"name":"A"}]}' }; if (/^Wähle Fotos/.test(o.input)) { gefragt = o.images.length; return { text: '{"fotos":[{"nr":2,"zeigt":"Affe"}]}' }; } bilderDa = Math.max(bilderDa, (o.images || []).length); assert.match(o.input, /WEBSITE/); assert.match(o.input, /geht allen anderen Regeln vor.*Mattglas/); return { text: H('a') }; } });
    const r = await eng.build({ ask: 'x', mode: 'fast' }); assert.equal(gefragt, 2); assert.equal(bilderDa, 1); assert.equal(r.art, 'website'); assert.match(r.best.issues.join(), /zu voll/); assert.ok(!/Dein Bild/.test(r.best.issues.join())); assert.ok(ev.some(m => m.stage === 'planung') && ev.some(m => m.stage === 'fotos' && m.bilder.length === 1)); }
  assert.equal(kurz('Erster Satz ist da. Zweiter ist zu lang', 30), 'Erster Satz ist da.'); assert.equal(kurz('eins zwei drei vier', 12), 'eins zwei …'); assert.equal(kurz('kurz', 9), 'kurz');
  // Bester gewinnt, Nachbesserung wird übernommen
  let r = rig({ plan: () => PLAN(3), draft: (o, n) => H('d' + n), judge: (o, n) => n === 1 ? J([1, 60], [2, 80, ['x']], [3, 70]) : J([2, 92]), repair: () => '<<<<<<< SUCHEN\n<p>d2</p>\n=======\n<p>neu</p>\n>>>>>>> ERSETZEN' }, () => rep(100));
  let b = await r.eng.build({ ask: 'x' }); assert.equal(b.best.nr, 2); assert.equal(b.best.html, H('neu')); assert.equal(b.others.length, 2); assert.deepEqual(r.log.filter(x => x === 'repair').length, 1);
  // Schlechtere Nachbesserung wird verworfen
  r = rig({ plan: () => PLAN(3), draft: (o, n) => H('d' + n), judge: (o, n) => n === 1 ? J([1, 80, ['x']], [2, 50], [3, 50]) : J([1, 60]), repair: () => H('kaputt') }, () => rep(100));
  b = await r.eng.build({ ask: 'x' }); assert.equal(b.best.html, H('d1'));
  // Ein Entwurf fällt aus, Bewertung fällt aus: trotzdem ein Ergebnis
  r = rig({ plan: () => PLAN(3), draft: (o, n) => n === 1 ? { error: 'weg' } : H('d' + n), judge: () => ({ error: 'weg' }), repair: () => ({ error: 'weg' }) }, h => rep(/d3/.test(h) ? 95 : 60, [{ text: 'm' }]));
  b = await r.eng.build({ ask: 'x' }); assert.equal(b.best.html, H('d3'));
  assert.equal(b.ohneUrteil, true, 'ausgefallene Bewertung wird gemeldet');
  // Alle fallen aus: verständlicher Fehler
  r = rig({ plan: () => PLAN(3), draft: () => ({ error: 'Limit erreicht' }) }, () => rep(100)); await assert.rejects(r.eng.build({ ask: 'x' }), e => e.message === 'Limit erreicht');
  // Abgeschnittene Antwort wird fortgesetzt; schnell = ein Entwurf ohne Bewertung
  r = rig({ plan: () => PLAN(1), draft: () => H('lang').slice(0, 40), more: () => H('lang').slice(40) }, () => rep(100));
  b = await r.eng.build({ ask: 'x', mode: 'fast' }); assert.equal(b.best.html, H('lang')); assert.deepEqual(r.log, ['plan', 'draft', 'more']);
  // Ändern
  r = rig({ edit: () => '<<<<<<< SUCHEN\nalt\n=======\nneu\n>>>>>>> ERSETZEN' }, () => rep(100)); assert.equal((await r.eng.edit({ ask: 'x', wish: 'y', html: H('alt') })).best.html, H('neu'));
  // „Reicht mir so“ während des Nachbesserns: bisher Bester bleibt
  let genug = false; const e2 = createEngine({ ask: async o => { const k = kind(o.input); if (k === 'repair') { genug = true; return { error: 'Abgebrochen.' }; } return { text: k === 'plan' ? PLAN(3) : k === 'judge' ? J([1, 90, ['x']], [2, 50], [3, 50]) : H('a') }; }, inspect: async () => rep(100), enough: () => genug });
  assert.equal((await e2.build({ ask: 'x' })).best.nr, 1);
  console.log('Ablauf ok');
})().catch(e => { console.error(e); process.exit(1); });
