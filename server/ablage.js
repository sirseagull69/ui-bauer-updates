// Kundenseiten auf der Platte: daten/seiten/<name>/{seite.json, index.html, alt/}
const fs = require('fs'), path = require('path');
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/, DOMAIN = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const BELEGT = new Set(['verwaltung', 'www', 'mail', 'smtp', 'imap', 'pop', 'ftp', 'ns1', 'ns2', 'autoconfig', 'autodiscover', 'mta-sts']);
const MAIL = /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*[a-z0-9]$/i;
// Eigene Texte dürfen Absätze haben
const absaetze = (t, n) => String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n);
const klar = t => Object.assign(new Error(t), { klar: true });
const zeile = (t, n) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim().slice(0, n);

// Erst ganz schreiben, dann umbenennen: Bei Stromausfall bleibt die alte oder die neue Datei, nie eine halbe
function schreibe(datei, inhalt) {
  const neu = datei + '.neu', f = fs.openSync(neu, 'w', 0o600);
  try { fs.writeFileSync(f, inhalt); fs.fsyncSync(f); } finally { fs.closeSync(f); }
  fs.renameSync(neu, datei);
}

const ANGABEN = { betreiber: 120, vertreten: 120, strasse: 120, ort: 120, email: 160, telefon: 60, register: 160, ustid: 40, aufsicht: 300 };

function createAblage(ordner, basis) {
  const wurzel = path.join(ordner, 'seiten'); fs.mkdirSync(wurzel, { recursive: true, mode: 0o700 });
  const seiten = new Map(), domains = new Map();
  const dir = n => path.join(wurzel, n);
  const merken = s => { for (const [d, n] of domains) if (n === s.name) domains.delete(d); seiten.set(s.name, s); for (const d of s.domains) domains.set(d, s.name); };
  for (const n of fs.readdirSync(wurzel)) {
    if (!NAME.test(n)) continue;
    // Eine kaputte Seite darf die anderen nicht mitreißen
    try { const s = JSON.parse(fs.readFileSync(path.join(dir(n), 'seite.json'), 'utf8')); merken(Object.assign({ online: false, empfaenger: '' }, s, { name: n, domains: Array.isArray(s.domains) ? s.domains : [], angaben: s.angaben || {}, texte: s.texte || {} })); }
    catch (e) { console.error('Seite „' + n + '“ ist nicht lesbar: ' + (e.code || e.message)); }
  }
  const hole = n => { const s = seiten.get(n); if (!s) throw klar('Diese Seite gibt es nicht.'); return s; };
  const sichern = s => { schreibe(path.join(dir(s.name), 'seite.json'), JSON.stringify(s, null, 1)); merken(s); return s; };
  const alte = n => { try { return fs.readdirSync(path.join(dir(n), 'alt')).filter(f => /^\d+\.html$/.test(f)).sort(); } catch (e) { return []; } };
  return {
    alle: () => [...seiten.values()].sort((a, b) => a.name.localeCompare(b.name)), hole, alte,
    hat: n => seiten.has(n),
    // Welche Seite gehört zu diesem Host? umleiten: www.domain.de geht auf domain.de
    zuHost(h) {
      if (domains.has(h)) return { seite: seiten.get(domains.get(h)) };
      if (h.startsWith('www.') && domains.has(h.slice(4))) return { seite: seiten.get(domains.get(h.slice(4))), umleiten: h.slice(4) };
      if (h.endsWith('.' + basis)) { const s = seiten.get(h.slice(0, -basis.length - 1)); if (s) return { seite: s }; }
      return null;
    },
    html: n => fs.readFileSync(path.join(dir(n), 'index.html'), 'utf8'),
    ladeHoch(n, html) {
      if (!NAME.test(n) || BELEGT.has(n)) throw klar('Der Name darf nur kleine Buchstaben, Ziffern und Striche haben, und „' + [...BELEGT].slice(0, 3).join('“, „') + '“ und ähnliche sind belegt.');
      const da = seiten.has(n), d = dir(n); fs.mkdirSync(path.join(d, 'alt'), { recursive: true, mode: 0o700 });
      if (da) { fs.copyFileSync(path.join(d, 'index.html'), path.join(d, 'alt', Date.now() + '.html')); for (const f of alte(n).slice(0, -5)) fs.rmSync(path.join(d, 'alt', f)); }
      schreibe(path.join(d, 'index.html'), html);
      return sichern(Object.assign(da ? { ...seiten.get(n) } : { name: n, online: false, domains: [], empfaenger: '', angaben: {}, texte: {} }, { geaendert: new Date().toISOString() }));
    },
    zurueck(n) {
      const s = hole(n), a = alte(n); if (!a.length) throw klar('Es gibt keine ältere Fassung.');
      const f = path.join(dir(n), 'alt', a[a.length - 1]); fs.renameSync(f, path.join(dir(n), 'index.html'));
      return sichern({ ...s, geaendert: new Date().toISOString() });
    },
    aendere(n, x) {
      const s = { ...hole(n) };
      if (x.titel !== undefined) s.titel = zeile(x.titel, 80);
      if (x.empfaenger !== undefined) { const m = zeile(x.empfaenger, 160); if (m && !MAIL.test(m)) throw klar('Die E-Mail-Adresse für Anfragen stimmt nicht.'); s.empfaenger = m; }
      if (x.domains !== undefined) {
        const l = [...new Set([].concat(x.domains).map(d => String(d).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '')).filter(Boolean))];
        for (const d of l) {
          if (!DOMAIN.test(d)) throw klar('„' + zeile(d, 60) + '“ ist keine Domain. Umlaute bitte in der xn--Schreibweise eintragen.');
          if (d.endsWith('.' + basis)) throw klar('Adressen unter ' + basis + ' vergibt der Server selbst.');
          if (domains.has(d) && domains.get(d) !== n) throw klar(d + ' gehört schon zur Seite „' + domains.get(d) + '“.');
        }
        s.domains = l;
      }
      if (x.angaben !== undefined) { s.angaben = {}; for (const k in ANGABEN) s.angaben[k] = zeile((x.angaben || {})[k], ANGABEN[k]); if (s.angaben.email && !MAIL.test(s.angaben.email)) throw klar('Die E-Mail-Adresse im Impressum stimmt nicht.'); }
      if (x.texte !== undefined) s.texte = { impressum: absaetze((x.texte || {}).impressum, 20000), datenschutz: absaetze((x.texte || {}).datenschutz, 60000) };
      if (x.online !== undefined) s.online = x.online === true;
      return sichern(s);
    },
    loesche(n) { hole(n); fs.rmSync(dir(n), { recursive: true, force: true }); seiten.delete(n); for (const [d, x] of domains) if (x === n) domains.delete(d); }
  };
}
module.exports = { createAblage, schreibe, klar, zeile, MAIL };
