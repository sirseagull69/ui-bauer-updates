// Gemeinfreie Fotos von Wikimedia Commons. Es gehen nur die Suchwörter raus. Klappt etwas nicht, gibt es eben keine Fotos.
const { session, nativeImage } = require('electron');
const UA = 'GnistaBuilder/2.6 (https://github.com/sirseagull69/ui-bauer-updates)';
const zeit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
// Eigene Sitzung ohne Speicher: getrennt vom Fenster der App, das selbst nicht ins Netz darf
let ses = null; const netz = () => ses || (ses = session.fromPartition('fotos'));
const MAX = 15 * 1024 * 1024, BILDER = /^https:\/\/upload\.wikimedia\.org\//;
const holen = (url, signal) => zeit(netz().fetch(url, { signal, headers: { 'User-Agent': UA, 'Api-User-Agent': UA } }), 15000).then(r => { if (!r.ok) throw new Error(String(r.status)); return r; });
const FREI = /^(cc0|public domain|pd\b|pd-|no restrictions)/i;
const text = h => String(h || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 80);

async function suche(q, signal) {
  const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrnamespace: '6', gsrlimit: '12', gsrsearch: q + ' filetype:bitmap haslicense:unrestricted filew:>1400', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist', iiurlwidth: '1600' });
  for (let i = 0; i < 3; i++) {
    const j = await (await holen(url, signal)).json();
    if (j.error) { await new Promise(r => setTimeout(r, 900 * (i + 1))); continue; } // Suche gerade überlastet
    return ((j.query && j.query.pages) || []).sort((a, b) => (a.index || 0) - (b.index || 0)).map(p => { const b = (p.imageinfo || [])[0] || {}, m = b.extmetadata || {}; return { titel: String(p.title || '').replace(/^File:|\.[a-z0-9]+$/gi, ''), url: b.thumburl, seite: b.descriptionurl, mime: b.mime, w: b.width, h: b.height, lizenz: text((m.LicenseShortName || {}).value), von: text((m.Artist || {}).value) }; })
      .filter(b => b.url && /jpeg|png|webp/.test(b.mime || '') && FREI.test(b.lizenz) && b.w / b.h < 2.6 && b.h / b.w < 1.8);
  }
  return [];
}
async function laden(b, signal) {
  if (!BILDER.test(b.url)) throw new Error('fremde Adresse'); // nur der Bildserver von Wikimedia
  const r = await holen(b.url, signal); if (Number(r.headers.get('content-length')) > MAX) throw new Error('zu groß');
  const roh = Buffer.from(await r.arrayBuffer()); if (roh.length > MAX) throw new Error('zu groß');
  const im = nativeImage.createFromBuffer(roh), g = im.getSize(); if (!g.width || !g.height) throw new Error('leer');
  const mal = (max, q) => { const k = Math.min(1, max / Math.max(g.width, g.height)); return (k < 1 ? im.resize({ width: Math.round(g.width * k), height: Math.round(g.height * k), quality: 'best' }) : im).toJPEG(q).toString('base64'); };
  return { name: b.titel.slice(0, 60), w: g.width, h: g.height, type: 'image/jpeg', data: mal(800, 72), voll: 'data:image/jpeg;base64,' + mal(1600, 82), quelle: { seite: b.seite, lizenz: b.lizenz, von: b.von } };
}
// Je Suche bis zu vier Treffer
async function fotos(suchen, signal) {
  const listen = await Promise.all(suchen.slice(0, 3).map(async q => { try { const r = [], t = await suche(q, signal); for (const b of (await Promise.allSettled(t.slice(0, 4).map(x => laden(x, signal))))) if (b.status === 'fulfilled') r.push(Object.assign(b.value, { suche: q })); return r; } catch (e) { return []; } }));
  return [].concat(...listen);
}
module.exports = { fotos };
