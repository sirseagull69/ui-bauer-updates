// Gemeinfreie Fotos von Wikimedia Commons. Es gehen nur die Suchwörter raus. Klappt etwas nicht, gibt es eben keine Fotos.
const UA = 'GnistaBuilder/2.6 (https://github.com/sirseagull69/ui-bauer-updates)';
const zeit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
// Eigene Sitzung ohne Speicher: getrennt vom Fenster der App, das selbst nicht ins Netz darf
let ses = null; const netz = () => ses || (ses = require('electron').session.fromPartition('fotos'));
// Netz und Verkleinern lassen sich austauschen: Der Heimserver hat kein Electron und verkleinert im Prüfer
const teile = { fetch: (url, o) => netz().fetch(url, o), klein: roh => {
  const im = require('electron').nativeImage.createFromBuffer(roh), g = im.getSize(); if (!g.width || !g.height) throw new Error('leer');
  const mal = (max, q) => { const k = Math.min(1, max / Math.max(g.width, g.height)); return (k < 1 ? im.resize({ width: Math.round(g.width * k), height: Math.round(g.height * k), quality: 'best' }) : im).toJPEG(q).toString('base64'); };
  return { w: g.width, h: g.height, klein: mal(800, 72), voll: mal(1600, 82) };
} };
const MAX = 15 * 1024 * 1024, BILDER = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//; // Vorschaubilder kommen seit Ende 2026 von thumb.wikimedia.org
const holen = (url, signal) => zeit(teile.fetch(url, { signal, headers: { 'User-Agent': UA, 'Api-User-Agent': UA } }), 15000).then(r => { if (!r.ok) throw new Error(String(r.status)); return r; });
const FREI = /^(cc0|public domain|pd\b|pd-|no restrictions)/i;
const text = h => String(h || '').replace(/<\/?(br|p|div|li|dd|tr)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 80);

const reihe = b => b.titel.replace(/[\s_-]*\(?[0-9a-f]{6,}\)?$|[\s_-]*\(?\d+\)?$/i, '').toLowerCase();

// Erst die genaue Suche (Lizenz und Breite schon bei Wikimedia gefiltert). Ist die Suche dort überlastet, was bei den teuren Filtern öfter vorkommt,
// folgt die einfache Suche nur mit den Wörtern; Lizenz und Breite werden dann hier geprüft.
async function suche(q, signal) {
  const adresse = (wie, n) => 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrnamespace: '6', gsrlimit: String(n), gsrsearch: q + wie, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist', iiurlwidth: '1600' });
  for (const [wie, n, pause] of [[' filetype:bitmap haslicense:unrestricted filew:>1400', 12, 900], [' filetype:bitmap haslicense:unrestricted filew:>1400', 12, 2500], [' filetype:bitmap', 40, 1500], ['', 40, 3000]]) {
    let j; try { j = await (await holen(adresse(wie, n), signal)).json(); } catch (e) { if (signal && signal.aborted) throw e; j = { error: e }; }
    if (j.error) { await new Promise(r => setTimeout(r, pause)); continue; } // Suche gerade überlastet
    const t = ((j.query && j.query.pages) || []).sort((a, b) => (a.index || 0) - (b.index || 0)).map(p => { const b = (p.imageinfo || [])[0] || {}, m = b.extmetadata || {}; return { titel: String(p.title || '').replace(/^File:|\.[a-z0-9]+$/gi, ''), url: b.thumburl, seite: b.descriptionurl, mime: b.mime, w: b.width, h: b.height, lizenz: text((m.LicenseShortName || {}).value), von: text((m.Artist || {}).value) }; })
      .filter(b => b.url && /jpeg|webp/.test(b.mime || '') && FREI.test(b.lizenz) && b.w >= 1400 && b.w / b.h < 2.6 && b.h / b.w < 1.8)
      .filter((b, i, l) => l.findIndex(x => reihe(x) === reihe(b)) === i); // dieselbe Aufnahme aus mehreren Blickwinkeln zählt einmal
    if (t.length || !wie) return t;
  }
  return [];
}
async function laden(b, signal) {
  if (!BILDER.test(b.url)) throw new Error("fremde Adresse"); // nur die Bildserver von Wikimedia
  const r = await holen(b.url, signal); if (Number(r.headers.get('content-length')) > MAX) throw new Error('zu groß');
  const roh = Buffer.from(await zeit(r.arrayBuffer(), 20000)); // auch das Herunterladen hat eine Frist
  if (roh.length > MAX) throw new Error('zu groß');
  const g = await teile.klein(roh);
  return { name: b.titel.slice(0, 60), w: g.w, h: g.h, type: 'image/jpeg', data: g.klein, voll: 'data:image/jpeg;base64,' + g.voll, quelle: { seite: b.seite, lizenz: b.lizenz, von: b.von } };
}
// Je Suche bis zu vier Treffer
async function fotos(suchen, signal) {
  const listen = await Promise.all(suchen.slice(0, 3).map(async q => { try { const r = [], t = await suche(q, signal); for (const b of (await Promise.allSettled(t.slice(0, 4).map(x => laden(x, signal))))) if (b.status === 'fulfilled') r.push(Object.assign(b.value, { suche: q })); return r; } catch (e) { return []; } }));
  return [].concat(...listen);
}
module.exports = { fotos, teile };
