// Ein Server für alles: Kundenseiten nach Adresse, Kontaktformulare, Verwaltung. Steht hinter Caddy oder einem Tunnel, der HTTPS macht.
const http = require('http'), zlib = require('zlib'), fs = require('fs'), path = require('path'), { createHash, createHmac, randomBytes } = require('crypto');
const { createAblage, schreibe, klar } = require('./ablage'), { createPost } = require('./post'), { createKontakt, zaehler, gleich, STUNDE } = require('./kontakt');
const { pruefe, hatFormular, MAX } = require('./pruefung'), RECHT = require('./recht');
const WEB = f => fs.readFileSync(path.join(__dirname, 'web', f), 'utf8');
// Seiten dürfen eigenes CSS und JavaScript, aber nichts nachladen und nur mit dem eigenen Server reden
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; media-src data: blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const CSP_VERWALTUNG = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const RECHTLICH = [['IMPRESSUM', 'impressum', 'Impressum'], ['DATENSCHUTZ', 'datenschutz', 'Datenschutz']];

function createServer({ ordner, basis, schluessel, transport, absender, ipKopf = 'x-forwarded-for', hosting = '', betreiberMail = '', dienste = '', jetzt = Date.now, grenzen = {} }) {
  if (!schluessel || schluessel.length < 32) throw new Error('VERWALTUNG_SCHLUESSEL fehlt oder ist kürzer als 32 Zeichen.');
  fs.mkdirSync(ordner, { recursive: true, mode: 0o700 });
  const gDatei = path.join(ordner, 'geheim'); if (!fs.existsSync(gDatei)) schreibe(gDatei, randomBytes(32).toString('hex'));
  const geheim = fs.readFileSync(gDatei, 'utf8'), ablage = createAblage(ordner, basis), post = createPost({ ordner, transport, absender, ablage: { hat: ablage.hat, hole: n => ({ ...ablage.hole(n), adresse: n + '.' + basis }) }, jetzt }), kontakt = createKontakt({ geheim, post, jetzt, ...grenzen });
  // Ein Hoster muss erreichbar sein und Meldungen annehmen: https://<BASIS>/melden, verlinkt in jedem Impressum
  const MELDEN = betreiberMail ? 'https://' + basis + '/melden' : '';
  const VERWALTUNG = 'verwaltung.' + basis, falsch = zaehler(STUNDE, jetzt), web = { '/': ['text/html', WEB('verwaltung.html')], '/verwaltung.js': ['text/javascript', WEB('verwaltung.js')], '/verwaltung.css': ['text/css', WEB('verwaltung.css')], '/gsf.woff2': ['font/woff2', fs.readFileSync(path.join(__dirname, 'web', 'gsf.woff2'))] }, skript = WEB('kontakt.js');
  const vorschau = n => createHmac('sha256', geheim).update('vorschau|' + n).digest('base64url').slice(0, 32);

  const raus = (res, status, art, inhalt, kopf) => { const b = Buffer.from(inhalt); res.writeHead(status, { 'Content-Type': art + '; charset=utf-8', 'Content-Length': b.length, 'X-Content-Type-Options': 'nosniff', 'Strict-Transport-Security': 'max-age=15552000', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cache-Control': 'no-store, no-transform', ...kopf }); res.end(res.req.method === 'HEAD' ? undefined : b); };
  const json = (res, status, d) => raus(res, status, 'application/json', JSON.stringify(d));
  const nichts = res => raus(res, 404, 'text/html', RECHT.blatt('Hier ist nichts', '<p>Unter dieser Adresse gibt es keine Seite.</p>', false), { 'Content-Security-Policy': CSP, 'X-Robots-Tag': 'noindex' });
  const lies = (req, max) => new Promise((ok, nein) => {
    const t = []; let n = 0; if (Number(req.headers['content-length']) > max) return nein(Object.assign(klar('Zu groß.'), { status: 413 }));
    req.on('data', d => { n += d.length; if (n > max) { nein(Object.assign(klar('Zu groß.'), { status: 413 })); req.removeAllListeners('data'); req.resume(); } else t.push(d); }).on('end', () => ok(Buffer.concat(t))).on('error', nein).on('aborted', () => nein(klar('Abgebrochen.')));
  });
  const liesJson = async (req, max) => { try { return JSON.parse(await lies(req, max)); } catch (e) { if (e.klar) throw e; throw Object.assign(klar('Das ließ sich nicht lesen.'), { status: 400 }); } };
  // Vor dem Server steht immer genau einer, der den Kopf setzt. Davor Mitgeschicktes ist erfunden, deshalb zählt nur der letzte Eintrag.
  const ipVon = req => { const k = String(req.headers[ipKopf] || '').split(',').pop().trim() || req.socket.remoteAddress || ''; return /^[0-9a-f]*:[0-9a-f:]+$/i.test(k) && !/\./.test(k) ? netz64(k) : k; };

  // Fertig zum Ausliefern gemerkt, solange sich die Seite nicht ändert
  const fertig = new Map();
  function seiteFertig(s) {
    const da = fertig.get(s.name); if (da && da.stand === s.geaendert) return da;
    const roh = ablage.html(s.name), formular = hatFormular(roh); let html = roh;
    // [IMPRESSUM] und [DATENSCHUTZ] im Fuß der Seite werden zu den echten Links
    for (const [w, pf, t] of RECHTLICH) html = html.replace(new RegExp('(<!--[\\s\\S]*?-->|<(?:script|style|title)\\b[\\s\\S]*?</(?:script|style|title)\\s*>)|<a\\b[^>]*>\\s*\\[' + w + '\\]\\s*</a>|\\[' + w + '\\]', 'gi'), (m, lassen) => lassen || `<a href="/${pf}" style="color:inherit">${t}</a>`);
    if (formular) html = html.replace(/<head\b[^>]*>/i, m => m + '<script src="/_gnista/kontakt.js"></script>');
    const links = RECHTLICH.map(x => x.slice(1)).filter(([p]) => !new RegExp('href\\s*=\\s*["\']?/' + p + '\\b', 'i').test(html)).map(([p, t]) => `<a href="/${p}" style="color:inherit;display:inline-block;padding:12px 10px">${t}</a>`).join('');
    if (links) { const i = html.toLowerCase().lastIndexOf('</body>'), n = `<nav aria-label="Rechtliches" style="flex:none;grid-column:1/-1;width:100%;box-sizing:border-box;padding:10px 16px 18px;text-align:center;font-size:15px">${links}</nav>`; html = i < 0 ? html + n : html.slice(0, i) + n + html.slice(i); }
    const x = { stand: s.geaendert, html, gz: zlib.gzipSync(html), formular, speicher: /\blocalStorage\b/.test(roh), etag: '"' + createHash('sha256').update(html).digest('base64url').slice(0, 24) + '"' };
    fertig.set(s.name, x); return x;
  }

  async function kunde(req, res, host, url, treffer) {
    const s = treffer.seite, pfad = url.pathname;
    if (treffer.umleiten) { res.writeHead(301, { Location: 'https://' + treffer.umleiten + req.url }); return res.end(); }
    if (!s.online) {
      // Vor dem Freischalten sieht die Seite nur, wer den Link aus der Verwaltung hat
      const k = url.searchParams.get('vorschau');
      if (k && gleich(k, vorschau(s.name))) { res.writeHead(302, { Location: '/', 'Set-Cookie': 'gnista_vorschau=' + k + '; HttpOnly; SameSite=Lax; Secure; Path=/; Max-Age=86400', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); return res.end(); }
      const c = /(?:^|;\s*)gnista_vorschau=([\w-]+)/.exec(req.headers.cookie || ''); if (!c || !gleich(c[1], vorschau(s.name))) return nichts(res);
    }
    const kopf = { 'Content-Security-Policy': CSP, 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', ...(s.online ? {} : { 'X-Robots-Tag': 'noindex' }) };
    if (pfad === '/_gnista/kontakt') {
      if (!seiteFertig(s).formular) return json(res, 404, { ok: false });
      if (req.method === 'GET') return json(res, 200, kontakt.marke(s));
      if (req.method !== 'POST') return json(res, 405, { ok: false });
      // Nur die eigene Seite darf senden. Fremde Seiten kämen am JSON-Kopf ohnehin nicht vorbei.
      let von = ''; try { von = new URL(req.headers.origin || '').host; } catch (e) {}
      if (von.replace(/:\d+$/, '') !== host || !/^application\/json\b/.test(req.headers['content-type'] || '')) return json(res, 403, { ok: false, text: 'Das hat nicht geklappt.' });
      const a = kontakt.sende(s, ipVon(req), await liesJson(req, 64 * 1024)); return json(res, a.status, a.body);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { ok: false });
    if (pfad === '/_gnista/kontakt.js') return raus(res, 200, 'text/javascript', skript, { 'Cache-Control': 'public, max-age=600, no-transform' });
    if (pfad === '/robots.txt') return raus(res, 200, 'text/plain', s.online ? 'User-agent: *\nAllow: /\n' : 'User-agent: *\nDisallow: /\n');
    if (pfad === '/impressum') return raus(res, 200, 'text/html', RECHT.impressum(s.angaben, s.texte.impressum, MELDEN), kopf);
    if (pfad === '/datenschutz') return raus(res, 200, 'text/html', RECHT.datenschutz(s.angaben, { ...seiteFertig(s), hosting, dienste, text: s.texte.datenschutz }), kopf);
    if (pfad !== '/' && pfad !== '/index.html') return nichts(res);
    const f = seiteFertig(s); Object.assign(kopf, { ETag: f.etag, 'Cache-Control': s.online ? 'public, no-cache, no-transform' : 'no-store, no-transform', Vary: 'Accept-Encoding' });
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, kopf); return res.end(); }
    // no-transform: Dazwischen (Cloudflare) darf niemand etwas in Kundenseiten einsetzen, deshalb wird hier selbst komprimiert
    const packen = /\bgzip\b/.test(req.headers['accept-encoding'] || ''); if (packen) kopf['Content-Encoding'] = 'gzip';
    raus(res, 200, 'text/html', packen ? f.gz : f.html, kopf);
  }

  const zeige = s => { const html = ablage.html(s.name), p = pruefe(s, html), o = post.offen(s.name); return { ...s, adresse: 'https://' + (s.domains[0] || s.name + '.' + basis), unteradresse: s.name + '.' + basis, vorschau: 'https://' + s.name + '.' + basis + '/?vorschau=' + vorschau(s.name), formular: p.formular, punkte: p.punkte, bereit: p.bereit, wartet: o.anzahl, fehler: o.fehler, alte: ablage.alte(s.name).length }; };
  async function verwaltung(req, res, url) {
    const pfad = url.pathname, kopf = { 'Content-Security-Policy': CSP_VERWALTUNG, 'X-Robots-Tag': 'noindex' };
    if (!pfad.startsWith('/api/')) { const w = web[pfad]; return w && /^(GET|HEAD)$/.test(req.method) ? raus(res, 200, w[0], w[1], kopf) : nichts(res); }
    const ip = ipVon(req);
    if (falsch.zahl(ip) >= 10) return json(res, 429, { error: 'Zu viele falsche Versuche. Warte eine Stunde.' });
    if (!gleich(createHash('sha256').update(String(req.headers.authorization || '')).digest('hex'), createHash('sha256').update('Bearer ' + schluessel).digest('hex'))) { falsch.dazu(ip); return json(res, 401, { error: 'Der Schlüssel stimmt nicht.' }); }
    const [, name, tat] = /^\/api\/seiten(?:\/([a-z0-9-]+))?(?:\/([a-z]+))?$/.exec(pfad) || [null, null, 'gibtsnicht'], w = req.method + ' ' + (name ? 'seite' : 'seiten') + (tat ? '/' + tat : '');
    if (w === 'GET seiten') return json(res, 200, { basis, seiten: ablage.alle().map(zeige) });
    if (w === 'PUT seite') {
      const html = new TextDecoder().decode(await lies(req, MAX)); if (!/^\s*(?:<!doctype html|<html)/i.test(html) || !/<head\b/i.test(html)) throw klar('Das ist keine Seite aus dem Builder. Nimm die gespeicherte HTML-Datei.');
      // Eine Seite, die schon öffentlich ist, darf durch ein Update nicht kaputtgehen
      if (ablage.hat(name) && ablage.hole(name).online) { const p = pruefe(ablage.hole(name), html); if (!p.bereit) throw klar('Die neue Fassung ist noch nicht fertig, online bleibt die alte. ' + p.punkte.filter(x => x.hart).map(x => x.text).join(' ')); }
      return json(res, 200, zeige(ablage.ladeHoch(name, html)));
    }
    if (w === 'PATCH seite') {
      const x = await liesJson(req, 64 * 1024), alt = { ...ablage.hole(name) }, neu = ablage.aendere(name, x);
      if (neu.online) { const p = pruefe(neu, ablage.html(name)); if (!p.bereit) { ablage.aendere(name, alt); throw klar(p.punkte.filter(q => q.hart).map(q => q.text).join(' ')); } }
      if (x.empfaenger !== undefined) post.schicke(true).catch(() => {});
      return json(res, 200, zeige(ablage.hole(name)));
    }
    if (w === 'POST seite/zurueck') {
      const s = ablage.zurueck(name), p = pruefe(s, ablage.html(name)); if (s.online && !p.bereit) ablage.aendere(name, { online: false });
      return json(res, 200, zeige(ablage.hole(name)));
    }
    if (w === 'DELETE seite') { ablage.loesche(name); post.vergiss(name); fertig.delete(name); return json(res, 200, {}); }
    json(res, 404, { error: 'Das gibt es nicht.' });
  }

  async function los(req, res) {
    const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, ''); let url; try { url = new URL(req.url, 'http://x'); } catch (e) { return json(res, 400, {}); }
    // Nur von innen: Caddy fragt, für welche Adressen es ein Zertifikat holen darf, Docker fragt nach dem Zustand
    if (!req.headers[ipKopf] && !req.headers['x-forwarded-for']) {
      if (url.pathname === '/_gnista/darf') { const d = String(url.searchParams.get('domain') || '').toLowerCase(); return json(res, d === VERWALTUNG || (MELDEN && d === basis) || ablage.zuHost(d) ? 200 : 404, {}); }
      if (url.pathname === '/_gnista/gesund') { const o = post.offen(); return json(res, 200, { ok: true, wartet: o.anzahl, haengt: !!o.anzahl && jetzt() - o.aelteste > STUNDE }); }
    }
    // Beim Tunnel kommen auch unverschlüsselte Aufrufe an, Caddy leitet sie schon selbst um
    if (/^http$/i.test(req.headers['x-forwarded-proto'] || '') && /^[a-z0-9.-]+$/.test(host)) { res.writeHead(308, { Location: 'https://' + host + url.pathname + url.search }); return res.end(); }
    if (host === VERWALTUNG) return verwaltung(req, res, url);
    if (host === basis && MELDEN && (url.pathname === '/melden' || (url.pathname === '/' && !ablage.zuHost(basis)))) return raus(res, 200, 'text/html', RECHT.meldeseite(hosting, betreiberMail), { 'Content-Security-Policy': CSP });
    const t = ablage.zuHost(host); return t ? kunde(req, res, host, url, t) : nichts(res);
  }
  const server = http.createServer((req, res) => { los(req, res).catch(e => { if (!e.klar) console.error(e.code || e.message); if (res.headersSent) return res.destroy(); json(res, e.status || (e.klar ? 400 : 500), e.klar ? { error: e.message, ok: false, text: e.message } : { error: 'Das hat nicht geklappt.', ok: false }); }); });
  server.requestTimeout = 120000; server.headersTimeout = 15000;
  const takt = setInterval(() => { post.schicke().catch(() => {}); kontakt.putzen(); falsch.putzen(); }, 30000); takt.unref(); server.on('close', () => clearInterval(takt));
  post.schicke(true).catch(() => {});
  return { server, post, ablage };
}
// Bei IPv6 hat ein Anschluss Billionen Adressen, gezählt wird deshalb das /64-Netz
function netz64(ip) { const [a, b = ''] = ip.split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : []; const voll = ip.includes('::') ? [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r] : l; return voll.slice(0, 4).map(x => parseInt(x || '0', 16).toString(16)).join(':') + '::/64'; }
module.exports = { createServer, netz64 };
