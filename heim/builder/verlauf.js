// Der Verlauf auf dem Server: je Entwurf und je Bild eine Datei. PC und Handy sehen dadurch dasselbe.
const fs = require('fs'), path = require('path'), { createHash } = require('crypto'), { schreiben, lesen } = require('./ablage');
const KENNUNG = /^[A-Za-z0-9_-]{1,60}$/, TAG = 864e5;
const fehler = (t, status) => Object.assign(new Error(t), { klar: true, status: status || 400 });
// Reihenfolge der Felder und Leeres zählen nicht: Gleicher Inhalt gibt immer denselben Stand
const ordnen = x => Array.isArray(x) ? x.map(ordnen) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter(k => x[k] !== undefined && x[k] !== null).sort().map(k => [k, ordnen(x[k])])) : x;
const stand = x => createHash('sha1').update(JSON.stringify(ordnen(x))).digest('hex').slice(0, 16);
const seite = x => !!x && typeof x === 'object' && typeof x.html === 'string' && !!x.html;
const liste = x => Array.isArray(x) ? x : [];
const fassungen = e => liste(e.old).length + liste(e.alts).reduce((n, a) => n + 1 + liste(a && a.old).length, 0);

function createVerlauf(ordner, { melden = () => {} } = {}) {
  const V = path.join(ordner, 'verlauf'), B = path.join(ordner, 'bilder'), P = path.join(ordner, 'papierkorb'), SET = path.join(ordner, 'einstellungen.json'); [V, B, P].forEach(d => fs.mkdirSync(d, { recursive: true }));
  const da = new Map(), pfad = (d, id) => { if (!KENNUNG.test(String(id))) throw fehler('Ungültige Kennung.'); return path.join(d, id + '.json'); };
  // Für die Liste: ohne Seiten, sonst müsste das Handy bei jedem Öffnen alles laden
  const leicht = r => { const e = r.eintrag; return { id: e.id, ask: String(e.ask || '').slice(0, 300), name: e.name, nr: e.nr, art: e.art, bilder: e.bilder, online: e.online && { url: e.online.url }, fern: true, rev: r.rev }; };
  const merken = r => da.set(r.eintrag.id, { rev: r.rev, zeit: r.zeit, kurz: leicht(r), bilder: liste(r.eintrag.bilder).map(String), fassungen: fassungen(r.eintrag), einlesen: r.einlesen });
  const kaputt = [];
  for (const f of fs.readdirSync(V).filter(f => f.endsWith('.json'))) { const r = lesen(path.join(V, f)); if (r && seite(r.eintrag) && r.eintrag.id + '.json' === f) merken(r); else kaputt.push(f); }
  if (kaputt.length) console.error('Nicht lesbar und deshalb nicht im Verlauf: ' + kaputt.join(', '));

  const holen = id => { const r = lesen(pfad(V, id)); if (!r) throw fehler('Diesen Entwurf gibt es nicht mehr.', 404); return r; };
  // basis: der Stand, auf dem die Änderung beruht. Hat inzwischen ein anderes Gerät geändert, wird nichts überschrieben
  function sichern(eintrag, { basis, einlesen, zeit } = {}) {
    if (!seite(eintrag)) throw fehler('Dieser Entwurf ist unvollständig.');
    const e = Object.assign({}, eintrag); delete e.fern; delete e.rev; delete e.temp; const datei = pfad(V, e.id), alt = da.get(e.id), rev = stand(e);
    if (alt && alt.rev === rev && einlesen === undefined) return { rev };
    if (alt && basis !== undefined && basis !== alt.rev) throw Object.assign(fehler('Dieser Entwurf wurde auf einem anderen Gerät geändert.', 409), { rev: alt.rev });
    const r = { rev, zeit: alt ? alt.zeit : zeit || Date.now(), einlesen: einlesen === undefined ? alt && alt.einlesen : einlesen, eintrag: e };
    schreiben(datei, JSON.stringify(r)); fs.rmSync(pfad(P, e.id), { force: true }); merken(r); melden(); return { rev };
  }
  // Gelöschtes bleibt 30 Tage im Papierkorb
  const loeschen = id => { const f = pfad(V, id); if (!da.has(id)) return; const z = new Date(); fs.renameSync(f, pfad(P, id)); fs.utimesSync(pfad(P, id), z, z); da.delete(id); melden(); };
  const bildSichern = b => { if (!b || typeof b !== 'object' || !/^data:(image\/(webp|jpeg|png|gif|avif)|video\/(mp4|webm));base64,[A-Za-z0-9+/=]+$/.test(b.voll) || !/^data:image\/(webp|jpeg|png|gif|avif);base64,[A-Za-z0-9+/=]+$/.test(b.klein)) throw fehler('Dieses Bild ist unlesbar.'); const f = pfad(B, b.id); if (!fs.existsSync(f)) { schreiben(f, JSON.stringify(b)); return true; } return false; };
  const bild = id => lesen(pfad(B, id));

  // Einlesen aus der Windows-App. Zweimal dieselbe Datei verdoppelt nichts, und was hier weiterbearbeitet wurde, bleibt.
  function einlesen(x) {
    if (!x || x.art !== 'gnista-export' || !Array.isArray(x.verlauf) || !Array.isArray(x.bilder)) throw fehler('Das ist kein Export aus dem Gnista Builder.');
    if (x.fassung !== 1) throw fehler('Dieser Export stammt aus einer neueren Version. Bring erst den Server auf den neuesten Stand.');
    const aus = { datei: { entwuerfe: x.verlauf.length, fassungen: x.verlauf.reduce((n, e) => n + (e ? fassungen(e) : 0), 0), bilder: x.bilder.length }, neu: 0, aktualisiert: 0, schonDa: 0, daneben: 0, unlesbar: 0, bilderNeu: 0, bilderSchonDa: 0 }, projekte = [];
    for (const b of x.bilder) try { bildSichern(b) ? aus.bilderNeu++ : aus.bilderSchonDa++; } catch (e) { aus.unlesbar++; }
    const n = x.verlauf.length; x.verlauf.forEach((e, i) => { try {
      if (!seite(e)) throw 0; e = Object.assign({}, e, { id: String(e.id) }); delete e.fern; delete e.rev; delete e.temp; const rev = stand(e), alt = da.get(e.id), t = parseInt(e.id, 36), zeit = t > 16e11 && t < 4e12 ? t : Date.now() - 1000 * (i + 1) - 1e9;
      if (e.online && /^prj_\w+$/.test(e.online.projekt)) projekte.push(e.online.projekt);
      if (!alt) { sichern(e, { einlesen: rev, zeit }); aus.neu++; }
      else if (alt.rev === rev || alt.einlesen === rev) aus.schonDa++;
      else if (alt.einlesen && alt.rev === alt.einlesen) { sichern(e, { einlesen: rev }); aus.aktualisiert++; } // hier unberührt, am PC weiterbearbeitet
      else { const zwei = Object.assign({}, e, { id: e.id.slice(0, 50) + '-pc', ask: e.ask }), r2 = stand(zwei), a2 = da.get(zwei.id); if (a2 && (a2.rev === r2 || a2.einlesen === r2)) aus.schonDa++; else if (a2 && a2.rev !== a2.einlesen) aus.schonDa++; else { sichern(zwei, { einlesen: r2, zeit }); aus.daneben++; } }
    } catch (f) { aus.unlesbar++; } }); void n;
    if (!lesen(SET) && x.einstellungen && typeof x.einstellungen === 'object') einstellungenSichern(x.einstellungen, true);
    // Zum Vergleichen wird nachgezählt, was wirklich auf der Platte liegt
    const ids = [...new Set(x.verlauf.filter(seite).map(e => String(e.id)))]; aus.server = { entwuerfe: ids.filter(id => { const r = lesen(path.join(V, id + '.json')); return r && seite(r.eintrag); }).length, fassungen: ids.reduce((s, id) => s + ((da.get(id) || {}).fassungen || 0), 0), bilder: x.bilder.filter(b => b && KENNUNG.test(String(b.id)) && lesen(path.join(B, b.id + '.json'))).length, gesamt: da.size };
    return { bericht: aus, projekte };
  }
  function einstellungenSichern(set, wiped) { if (!set || typeof set !== 'object' || JSON.stringify(set).length > 20000) throw fehler('Ungültige Einstellungen.'); schreiben(SET, JSON.stringify({ set, wiped: !!wiped })); }
  // Bilder, die weder im Verlauf noch im Papierkorb vorkommen, und alter Papierkorb
  function aufraeumen(jetzt = Date.now()) {
    for (const f of fs.readdirSync(P)) { const d = path.join(P, f); if (jetzt - fs.statSync(d).mtimeMs > 30 * TAG) fs.rmSync(d, { force: true }); }
    const noetig = new Set(); da.forEach(x => x.bilder.forEach(b => noetig.add(b))); for (const f of fs.readdirSync(P)) { const r = lesen(path.join(P, f)); if (r && r.eintrag) liste(r.eintrag.bilder).forEach(b => noetig.add(String(b))); }
    if (kaputt.length) return; // Solange etwas unlesbar ist, könnte ein Bild noch dazugehören
    for (const f of fs.readdirSync(B)) { const d = path.join(B, f); if (!noetig.has(f.replace(/\.json$/, '')) && jetzt - fs.statSync(d).mtimeMs > 7 * TAG) fs.rmSync(d, { force: true }); }
  }
  return { holen, sichern, loeschen, bild, bildSichern, einlesen, aufraeumen, einstellungenSichern, einstellungen: () => lesen(SET) || { set: {}, wiped: false },
    liste: () => [...da.values()].sort((a, b) => b.zeit - a.zeit).map(x => x.kurz), hat: id => da.has(id), revVon: id => (da.get(id) || {}).rev, zahl: () => da.size };
}
module.exports = { createVerlauf, stand, KENNUNG };
