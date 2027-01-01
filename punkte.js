// Was beim Nachbessern gerade behoben wird: Mängel in einfachen Worten, dazu die Stelle auf der Seite.
const WORTE = {
  breit: 'Die Seite ist breiter als der Bildschirm', leer: 'Die Seite zeigt fast keinen Text', kontrast: 'Schrift ist schlecht zu lesen', klein: 'Schrift ist zu klein', dicht: 'Zu viel kleiner Text',
  schnitt: 'Text ist abgeschnitten', tippen: 'Zu klein zum Tippen', name: 'Ein Knopf hat keine Beschriftung', lorem: 'Blindtext steht noch da', ueberlappt: 'Text liegt übereinander', raus: 'Text ragt aus seinem Kasten',
  treppe: 'Zeilen sind schief eingerückt', halbleer: 'Rechts bleibt zu viel leer', weg: 'Ein Link führt aus der Seite heraus', thema: 'Die dunkle Fassung stimmt noch nicht', tot: 'Ein Klick bewirkt nichts', dialog: 'Ein Browser-Fenster springt auf',
  haengt: 'Die Seite bleibt hängen', js: 'Ein Fehler im Programm der Seite', netz: 'Die Seite lädt etwas aus dem Internet', funk: 'Die Seite will ins Internet', voll: 'Der erste Bildschirm ist zu voll', rang: 'Die Hauptüberschrift ist zu klein',
  rest: 'Im Code steht ein Rest vom Ändern', groessen: 'Zu viele verschiedene Schriftgrößen', bild: 'Dein Bild fehlt noch',
  foto: 'Es ist kein Foto zu sehen', angebot: 'Ausgedachtes steht auf der Seite', luecke: 'Hier fehlt ein Bild', formular: 'Das Formular tut so, als wäre etwas gesendet', neustart: 'Es fehlt ein Knopf für „Noch mal“', speicher: 'Gespeicherte Daten stören den Start', beispiele: 'Beispiele lassen sich nicht auf einmal entfernen', erfunden: 'Erfundene Angaben stehen auf der Seite'
};
const MIT_TEXT = /^(kontrast|klein|schnitt|tippen|ueberlappt|raus|tot|treppe|angebot|erfunden)$/;
const knapp = (s, n) => { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:.]$/, '') + ' …'; };
const zitate = t => [...String(t).matchAll(/„([^“]+)“/g)].map(m => m[1].replace(/\s*…$/, '').trim()).filter(x => x.length > 1);
const vorn = t => (/^(Handy|Dunkel): /.exec(t) || [])[1] || '';

// Gemessener Mangel: kurzer Satz und Hinweise, wo er sitzt
function einfach(i) {
  const v = vorn(i.text), z = zitate(i.text), w = WORTE[i.k] || knapp(String(i.text).replace(/^(Handy|Dunkel): /, ''), 70);
  const sel = [...String(i.text).matchAll(/<([a-z][\w-]*)(?: id=([\w-]+)| class=([\w-]+))?>/g)].map(m => m[1] + (m[2] ? '#' + m[2] : m[3] ? '.' + m[3] : '')).filter(s => /[#.]/.test(s));
  return { t: w + (v === 'Handy' && i.k !== 'tippen' ? ' (Handy)' : v === 'Dunkel' ? ' (dunkle Fassung)' : '') + (z.length && MIT_TEXT.test(i.k) ? ': „' + knapp(z[0], 28) + '“' : ''), z: 'offen', ort: { sel: sel.slice(0, 3), text: z.slice(0, 3) } };
}
// Alle Punkte einer Runde. voll geht an Claude, der Rest an die Oberfläche.
function punkteVon(issues, flaws) {
  return (issues || []).map(i => Object.assign(einfach(i), { voll: (i.hard ? '[schwer] ' : '') + i.text, k: i.k, v: vorn(i.text) }))
    .concat((flaws || []).map(f => { const o = typeof f === 'string' ? { text: f } : f, s = knapp(o.stelle, 60).replace(/\s*…$/, ''); return { t: knapp(o.kurz || String(o.text).split(/[.;:](?=\s)/)[0], 70).replace(/\.$/, ''), z: 'offen', ort: { sel: [], text: s.length > 1 ? [s] : zitate(o.text).slice(0, 2) }, voll: o.text, k: '' }; }));
}
const anzeige = l => l.map(({ t, z, ort }) => ({ t, z, ort }));

// Wo greift eine Änderung? Auswahl aus dem Stil oder die Marke und der Text im Inhalt
function ort(html, find) {
  const sel = [], text = [], at = html.indexOf(find.trim()), davor = at < 0 ? '' : html.slice(0, at), offen = w => davor.lastIndexOf('<' + w) > davor.lastIndexOf('</' + w);
  if (at >= 0 && offen('style')) {
    const auf = davor.lastIndexOf('{'), teil = auf > davor.lastIndexOf('}') ? davor.slice(0, auf).split(/[{};]|\*\/|>\s*\n/).pop() + '{' : '';
    for (const m of (teil + find).matchAll(/([^{};]+)\{/g)) for (let s of m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(',')) {
      s = s.replace(/::?[\w-]+(\([^)]*\))?/g, '').replace(/\[data-theme[^\]]*\]/g, '').trim(); if (s && !/^@|^(html|body|\*|from|to|[\d.]+%)$|[()]/.test(s) && !sel.includes(s)) sel.push(s); }
  } else if (at >= 0 && offen('script')) { // im Programm: was direkt oder über einen Namen angesprochen wird, sonst die Zeichenfläche
    const HOLT = `(?:document\\.)?(?:getElementById|querySelector|\\$)\\(\\s*['"]([#.]?[\\w-]+)['"]`, dazu = s => { const id = /^[#.]/.test(s) ? s : '#' + s; if (!sel.includes(id)) sel.push(id); };
    for (const m of find.matchAll(new RegExp(HOLT, 'g'))) dazu(m[1]);
    for (const m of html.matchAll(new RegExp(`([\\w$]+)\\s*[=:]\\s*` + HOLT, 'g'))) if (new RegExp('(^|[^\\w$])' + m[1].replace(/\$/g, '\\$') + '(?![\\w$])').test(find)) dazu(m[2]);
    if (!sel.length && /<canvas\b/i.test(html)) sel.push('canvas'); }
  else {
    for (const m of find.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) { const id = /\bid=["']?([\w-]+)/.exec(m[2]), c = /\bclass=["']?([\w-]+)/.exec(m[2]); if (id) sel.push('#' + id[1]); else if (c) sel.push(m[1].toLowerCase() + '.' + c[1]); else if (/^(h1|nav|header|footer|main)$/i.test(m[1])) sel.push(m[1].toLowerCase()); if (sel.length) break; }
    const t = find.replace(/<[^>]*>/g, '\n').split('\n').map(x => x.replace(/&[a-z]+;/g, ' ').trim()).filter(x => x.length > 3 && !/[<>{}=]/.test(x)); if (t.length) text.push(knapp(t[0], 60).replace(/\s*…$/, ''));
  }
  return { sel: sel.slice(0, 4), text };
}

// Liest mit, während Claude die Änderungsblöcke schreibt: welcher Punkt ist dran, welche sind durch, wo sitzt die Stelle?
function mitlesen(t, html, liste) {
  const nr = s => { const m = [...s.matchAll(/PUNKTE?\s*:?\s*(\d+(?:\s*(?:,|und)\s*\d+)*)/gi)].pop(); return m ? m[1].match(/\d+/g).map(x => x - 1).filter(x => liste[x]) : null; };
  const teile = t.split(/<{5,}\s*SUCHEN[^\n]*\n/), gesehen = new Set(); let dran = nr(teile[0]) || [], marke = null, fertig = 0; const neu = liste.map(() => []);
  for (let i = 1; i < teile.length; i++) {
    const [block, ...rest] = teile[i].split(/>{5,}\s*ERSETZEN/), zu = rest.length > 0, f = /^([\s\S]*?)\r?\n={5,}\r?\n?([\s\S]*)/.exec(block);
    if (f) marke = ort(html, f[1]); if (!zu) continue; fertig++; if (f && f[2].trim()) dran.forEach(x => neu[x].push(f[2].trim()));
    const n = nr(rest.join('')); if (n || i < teile.length - 1) { const alt = dran; dran = n || []; alt.forEach(x => dran.includes(x) || gesehen.add(x)); }
  }
  if (marke && dran.length) { const o = liste[dran[0]].ort; marke = { sel: marke.sel.concat(o.sel), text: marke.text.concat(o.text) }; }
  return { fertig, marke, neu, punkte: liste.map((p, i) => Object.assign({}, p, { z: gesehen.has(i) ? 'bearbeitet' : dran.includes(i) ? 'dran' : 'offen' })) };
}
// Wird die Antwort auf eine Rückfrage eingebaut, gibt es keine Mängelliste. Die Punkte entstehen beim Mitlesen: Vor jedem Block steht, was sich dort ändert
function mitlesenNeu(t, html, kopf) {
  const teile = t.split(/<{5,}\s*SUCHEN[^\n]*\n/), liste = [], neu = []; let marke = null, fertig = 0, jetzt = -1;
  const satz = s => { const m = [...s.matchAll(/^[^\S\n]*[*„"]*ÄNDERUNG\s*:\s*([^\n]+)\n/gim)].pop(), k = m && knapp(m[1].replace(/\*+/g, '').trim().replace(/^[„"]([^„“"]*)[“"]\.?$/, '$1'), 70).replace(/\.$/, ''); if (!k) return; jetzt = liste.findIndex(p => p.t === k);
    if (jetzt < 0) { liste.push({ t: k, k: '', ort: { sel: [], text: [] } }); neu.push([]); jetzt = liste.length - 1; } };
  for (let i = 0; i < teile.length; i++) {
    const zu = i ? teile[i].split(/>{5,}\s*ERSETZEN/) : [teile[0]], f = i && /^([\s\S]*?)\r?\n={5,}\r?\n?([\s\S]*)/.exec(zu[0]);
    if (f) { marke = ort(html, f[1]); if (jetzt >= 0) { const o = liste[jetzt].ort; o.sel = [...new Set(o.sel.concat(marke.sel))].slice(0, 4); o.text = o.text.concat(marke.text).slice(0, 2); } }
    if (i && zu.length > 1) { fertig++; if (f && f[2].trim() && jetzt >= 0) neu[jetzt].push(f[2].trim()); }
    const alt = jetzt; satz(i ? zu.slice(1).join('') : zu[0]); if (jetzt !== alt) marke = null;
  }
  return { fertig, marke, neu: [[]].concat(neu), punkte: [Object.assign({}, kopf, { z: liste.length ? 'fertig' : 'dran' })].concat(liste.map((p, i) => Object.assign({}, p, { z: i === jetzt ? 'dran' : 'bearbeitet' }))) };
}
// Steht die neue Fassung im Fenster, zeigt der Rundgang, was sich geändert hat
const geaendert = (liste, neu, html) => liste.map((p, i) => { const l = ((neu || [])[i] || []).map(x => ort(html, x)); return Object.assign({}, p, { z: p.z === 'dran' ? 'bearbeitet' : p.z, ort: { sel: [].concat(...l.map(o => o.sel)).slice(0, 4), text: [].concat(...l.map(o => o.text)).slice(0, 2) } }); });
// Beim Schreiben heißt es nur „bearbeitet“. Nach der neuen Prüfung zählt die Messung, nicht was Claude behauptet
const nachgemessen = (liste, issues) => liste.map(p => Object.assign({}, p, { z: p.k ? (issues.some(i => i.k === p.k && vorn(i.text) === p.v) ? 'offen' : 'fertig') : p.z === 'dran' ? 'bearbeitet' : p.z }));
// Punkte ohne Messwert (k ist leer) entscheidet der zweite Blick auf die Fotos. offen: Nummern, die noch zu sehen sind
const nachgesehen = (liste, offen) => liste.map((p, i) => (p.k ? p : Object.assign({}, p, { z: offen.includes(i) ? 'offen' : 'fertig' })));

const REGEL = 'Schreib direkt vor jeden Änderungsblock eine eigene Zeile „PUNKT n“ mit der Nummer des Punkts, den er behebt, bei mehreren „PUNKT 2, 5“. Alle Blöcke zu einem Punkt stehen direkt nacheinander.';
const AENDERUNG = 'Schreib direkt vor jeden Änderungsblock eine eigene Zeile „ÄNDERUNG: …“ mit dem, was man danach auf der Seite Neues sieht, in höchstens 7 einfachen Wörtern, ohne Fachwörter. Gehören mehrere Blöcke zusammen, steht vor jedem derselbe Satz, und sie folgen direkt aufeinander.';
module.exports = { punkteVon, anzeige, mitlesen, mitlesenNeu, AENDERUNG, geaendert, nachgemessen, nachgesehen, ort, einfach, REGEL };
