// Gnista Builder für den Heimserver: dieselbe Oberfläche und derselbe Ablauf wie in der Windows-App, nur im Browser.
// Ersetzt main.js und preload.js. engine.js, runner.js, online.js, turbo.js und antworten.js kommen unverändert aus dem Hauptordner.
const http = require('http'), fs = require('fs'), path = require('path'), { randomBytes } = require('crypto'), { WebSocketServer } = require('ws');
const WURZEL = path.join(__dirname, '..', '..'), q = n => require(path.join(WURZEL, n)), WEB = path.join(__dirname, '..', 'web');
const { createEngine, SYSTEM } = q('engine'), { einbetten, daten: schriftDaten } = q('schriften'), { createOnline } = q('online'), { createTurbo } = q('turbo'), { createAntworten, SYSTEM: ANTWORT_SYSTEM } = q('antworten'), { fotos, teile } = q('fotos');
const { schreiben, lesen, geheim } = require('./ablage'), { createVerlauf, KENNUNG } = require('./verlauf'), { createAnmeldung } = require('./anmeldung'), { createPruefer } = require('./pruefer'), { createSpeicher } = require('./speicher'), { createClaude } = require('./claude'), { createLaeufe } = require('./laeufe'), { createSicherung } = require('./sicherung');
const klar = (t, status) => Object.assign(new Error(t), { klar: true, status });

function createServer(o) {
  const A = new URL(o.adresse), V = new URL(o.vorschau), daheim = h => /^(localhost|127\.0\.0\.1)$/.test(h);
  if (A.origin === V.origin) throw new Error('Builder und Vorschau brauchen zwei verschiedene Namen.');
  // Ohne HTTPS nur auf der Maschine selbst: Sonst ginge das Passwort offen durchs Heimnetz
  for (const u of [A, V]) if (u.protocol !== 'https:' && !(u.protocol === 'http:' && daheim(u.hostname))) throw new Error('Ohne HTTPS läuft der Builder nur unter localhost. Falsch eingetragen: ' + u.origin);
  const sicher = A.protocol === 'https:', KEKS = (sicher ? '__Host-' : '') + 'gnista', GERAET = (sicher ? '__Host-' : '') + 'gnista-geraet', WS = (sicher ? 'wss://' : 'ws://') + A.host;
  [o.daten, o.geheim, o.arbeit].forEach(d => fs.mkdirSync(d, { recursive: true, mode: 0o700 }));
  const offen = new Set(), an = m => { const t = JSON.stringify(m); offen.forEach(w => { if (w.readyState === 1) w.send(t); }); };
  let gleich = null; const verlauf = createVerlauf(o.daten, { melden: () => { if (!gleich) gleich = setTimeout(() => { gleich = null; an({ t: 'verlauf', liste: verlauf.liste() }); }, 60); } });
  const wer = createAnmeldung(o.geheim, { weg: id => offen.forEach(w => { if (w.sitzung === id) w.close(4001); }) });
  const sysFile = path.join(o.arbeit, 'system-prompt.txt'), frageSys = path.join(o.arbeit, 'antwort-prompt.txt'), cwd = path.join(o.arbeit, 'leer'); fs.mkdirSync(cwd, { recursive: true }); fs.writeFileSync(sysFile, SYSTEM); fs.writeFileSync(frageSys, ANTWORT_SYSTEM);
  const claude = createClaude(o.geheim), pruefer = o.pruefer || createPruefer(o.socket), speicher = o.speicher || createSpeicher(), vercel = geheim(o.geheim, 'vercel'), turbo = createTurbo(geheim(o.geheim, 'turbo'));
  const online = createOnline(Object.assign({ fetch }, vercel)), ZAEHL = path.join(o.daten, 'antworten.json');
  const antworten = createAntworten({ ask: x => claude.lauf(Object.assign({ sysFile: frageSys, cwd }, x)), laden: () => lesen(ZAEHL), sichern: l => schreiben(ZAEHL, JSON.stringify(l)) });
  const sicherung = createSicherung({ daten: o.daten, geheim: o.geheim, zielVerlauf: o.sicherungVerlauf, zielSchluessel: o.sicherungSchluessel, vorher: () => verlauf.aufraeumen() });
  teile.fetch = (url, x) => fetch(url, Object.assign({ redirect: 'error' }, x)); teile.klein = roh => pruefer.klein(roh);

  // Dasselbe wie „bauer:make“ in main.js
  const laeufe = createLaeufe({ ordner: o.daten, verlauf, speicher, grenzen: o.grenzen, an: L => an({ t: 'lauf', lauf: L }),
    melden: (id, nr, m, r, L) => { const t = JSON.stringify(m ? { t: 'e', id, nr, m } : { t: 'fertig', id, r }), kurz = m ? null : JSON.stringify({ t: 'ende', id, kind: L.kind, name: r.best && r.best.name, error: r.error, aborted: r.aborted }); offen.forEach(w => { if (w.readyState !== 1) return; if (w.folgt.has(id)) w.send(t); else if (kurz) w.send(kurz); }); },
    bauen: async ({ kind, opts, signal, antworten, genug, kinder, emit, platz }) => {
      const model = String(opts.model || ''), normal = x => claude.lauf(Object.assign({ model, sysFile, cwd, onModel: name => emit({ stage: 'model', name }), onWarten: grund => emit({ stage: 'warten', grund }) }, x));
      const tb = opts.turbo === true ? turbo.bau({ ersatz: normal, melden: x => emit({ stage: 'turbo', usd: x.usd, grund: x.grund }) }) : null;
      const ask = async x => { await platz('claude'); if (signal.aborted) return { error: 'Abgebrochen.', aborted: true }; const r = tb ? tb.start(Object.assign({ onModel: name => emit({ stage: 'model', name }) }, x)) : normal(x); kinder.add(r); try { return await r.promise; } finally { kinder.delete(r); } };
      const eng = createEngine({ ask, inspect: async (h, on) => { await platz('pruefen'); return pruefer.inspect(einbetten(h), signal, on); }, fotos: s => fotos(s, signal), emit, signal, enough: genug, antworten });
      const r = await (kind === 'edit' ? eng.edit(opts) : eng.build(opts)); if (tb) r.turbo = { usd: tb.kosten(), grund: tb.grund() }; return r;
    } });

  let einzeln = Promise.resolve(); const texte = new Map(); // Übersetzen nach React und Vue: eines nach dem anderen
  const RUFE = {
    make: x => { laeufe.starten(x.id, x.kind, x.opts); return {}; }, enough: x => { laeufe.genug(x.id); return {}; }, antwort: x => { laeufe.antwort(x.id, { frage: String(x.frage), antwort: String(x.antwort) }); return {}; }, abort: x => { laeufe.abbrechen(x.id); const r = texte.get(x.id); if (r) r.kill(); return {}; },
    run: x => { const p = einzeln.then(async () => { await speicher.genug(600); const r = claude.lauf({ input: String(x.input).slice(0, 4e6), model: String(x.model || ''), sysFile, cwd }); texte.set(x.id, r); try { const a = await r.promise; return { text: a.text, error: a.error }; } finally { texte.delete(x.id); } }).catch(e => ({ error: e.message })); einzeln = p; return p; },
    stelle: x => pruefer.stelle({ html: String(x.html), w: Number(x.w), h: Number(x.h), px: x.px, py: x.py }),
    'antworten.fragen': x => antworten.fragen(x), 'antworten.stand': () => antworten.stand(), 'antworten.halt': () => { antworten.halt(); return {}; },
    'online.status': () => online.status(), 'online.verbinden': x => online.verbinden(String(x)), 'online.trennen': () => online.trennen(), 'online.hoch': x => online.hoch({ name: String(x.name), html: String(x.html), projekt: x.projekt ? String(x.projekt) : '' }), 'online.weg': x => online.weg(String(x)),
    'turbo.status': () => turbo.status(), 'turbo.verbinden': x => turbo.verbinden(String(x)), 'turbo.trennen': () => turbo.trennen(), 'turbo.grenze': x => turbo.grenze(Number(x)),
    server: async (x, s) => ({ version: o.version, claude: claude.status(), pruefer: await pruefer.gesund(), geraete: wer.geraete(s.id), sicherung: sicherung.status(), entwuerfe: verlauf.zahl(), frei: Math.round(speicher.frei()) }),
    claudeTesten: () => claude.testen(sysFile), sichern: () => sicherung.machen(), abmelden: (x, s) => { wer.abmelden(x && x.id ? String(x.id) : s.id); return {}; }
  };
  // Lange Rufe halten keine Verbindung offen: Nach 20 Sekunden fragt der Browser einfach noch mal nach. So stört weder das Tor davor noch ein schlafendes Handy
  const rufe = new Map(), geduld = p => Promise.race([p.then(r => ({ r })), new Promise(f => setTimeout(() => f({ warte: true }), o.geduld || 20000))]);
  async function ruf(x, s) {
    const k = s.id + ':' + x.n; let p = rufe.get(k); if (p) return geduld(p); if (x.nur) throw klar('Der Server wurde neu gestartet. Versuch es noch mal.', 410);
    if (!Object.hasOwn(RUFE, x.was)) throw klar('Unbekannt.', 404); if (rufe.size > 500) throw klar('Zu viele Anfragen.', 429);
    p = Promise.resolve().then(() => RUFE[x.was](x.x, s)); if (/^[a-z0-9]{8,40}$/i.test(x.n)) { rufe.set(k, p); p.catch(() => {}).then(() => setTimeout(() => rufe.delete(k), 5 * 60e3).unref()); } return geduld(p);
  }

  const kopf = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-DNS-Prefetch-Control': 'off', 'Cache-Control': 'no-store' }, HSTS = sicher ? { 'Strict-Transport-Security': 'max-age=31536000' } : {};
  const seitenkopf = nonce => ({ 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), hid=(), payment=()', 'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' ${WS}; frame-src ${V.origin}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
  // Die Vorschau: ein leerer Rahmen unter eigenem Namen. Er kennt weder Anmeldung noch Verlauf und bekommt die Seite vom Builder hineingereicht.
  // Die Inhaltsregel gilt danach auch für die gebaute Seite: Sie darf nichts laden und nichts wegschicken
  const RAHMEN = fs.readFileSync(path.join(WEB, 'rahmen.html'), 'utf8').replace('__BUILDER__', JSON.stringify(A.origin)), RAHMENREGEL = `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' data: blob:; style-src 'unsafe-inline' data: blob:; img-src data: blob:; font-src data: blob:; media-src data: blob:; worker-src blob: data:; connect-src data: blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors ${A.origin}; sandbox allow-scripts allow-forms`;
  const VERBOTEN = 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), hid=(), payment=(), clipboard-read=(), display-capture=(), midi=(), local-network-access=()';
  const FEST = { '/bruecke.js': ['bruecke.js', 'text/javascript'], '/danach.js': ['danach.js', 'text/javascript'], '/anmelden.js': ['anmelden.js', 'text/javascript'], '/heim.css': ['heim.css', 'text/css'] }, ALLG = { '/pruefzettel.js': ['pruefzettel.js', 'text/javascript'], '/fonts/gsf.woff2': ['fonts/gsf.woff2', 'font/woff2'], '/build/icon.png': ['build/icon.png', 'image/png'], '/favicon.ico': ['build/icon.png', 'image/png'] };
  const START = new Set(fs.readdirSync(path.join(WURZEL, 'start'), { recursive: true }).map(f => '/start/' + String(f).replace(/\\/g, '/')).filter(f => /\.(js|css|webp|woff2)$/.test(f)));
  const roh = fs.readFileSync(path.join(WURZEL, 'index.html'), 'utf8'), SKRIPT = '\n<script>\n'; if (roh.split(SKRIPT).length !== 2) throw new Error('index.html hat nicht genau ein Hauptskript.');
  const ANMELDEN = fs.readFileSync(path.join(WEB, 'anmelden.html'), 'utf8');
  function start(s) {
    const nonce = randomBytes(18).toString('base64'), g = JSON.stringify({ vorschau: V.origin, version: o.version, verlauf: verlauf.liste(), einstellungen: verlauf.einstellungen(), laufend: laeufe.laufend() }).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '');
    const [vor, nach] = roh.split(SKRIPT), ende = nach.lastIndexOf('</script>') + 9, mitNonce = vor.replace(/<script src=/g, `<script nonce="${nonce}" src=`);
    return [seitenkopf(nonce), mitNonce.replace(/<head(\s[^>]*)?>/i, m => m + '<link rel="stylesheet" href="/heim.css">') + `\n<script nonce="${nonce}">window.__gnista=${g}</script><script nonce="${nonce}" src="/bruecke.js"></script>\n<script nonce="${nonce}">\n` + nach.slice(0, ende) + `<script nonce="${nonce}" src="/danach.js"></script>` + nach.slice(ende)];
  }
  const kekse = r => Object.fromEntries(String(r.headers.cookie || '').split(/;\s*/).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
  const keks = (n, w, ms) => `${n}=${w}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(ms / 1000)}${sicher ? '; Secure' : ''}`;
  // Hinter dem Tor steht die echte Adresse des Geräts als letzter Eintrag in X-Forwarded-For. Nur glauben, wenn das so eingestellt ist
  const ipVon = r => { const x = o.hinterTor && String(r.headers['x-forwarded-for'] || '').split(',').pop().trim(); return x && require('net').isIP(x) ? x : r.socket.remoteAddress || ''; };
  const body = (r, max) => new Promise((ja, nein) => { const t = []; let n = 0; if (Number(r.headers['content-length']) > max) { r.resume(); return nein(klar('Das ist zu groß.', 413)); } r.on('data', d => { n += d.length; if (n > max) { nein(klar('Das ist zu groß.', 413)); r.destroy(); } else t.push(d); }); r.on('end', () => ja(Buffer.concat(t))); r.on('error', nein); });
  const json = async (r, max) => { if (!/^application\/json\b/.test(r.headers['content-type'] || '')) throw klar('Falsche Art von Anfrage.', 415); try { return JSON.parse((await body(r, max)).toString('utf8')); } catch (e) { if (e.klar) throw e; throw klar('Die Datei ist unlesbar oder unvollständig.', 400); } };

  const server = http.createServer(async (r, a) => {
    const gib = (status, h, t) => { a.writeHead(status, Object.assign({}, kopf, HSTS, h)); a.end(r.method === 'HEAD' ? undefined : t); }, gibJson = (x, status, h) => gib(status || 200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, h), JSON.stringify(x));
    try {
      const host = String(r.headers.host || '').toLowerCase(), pfad = new URL(r.url, 'http://x').pathname, liest = r.method === 'GET' || r.method === 'HEAD';
      if (pfad === '/gesund' && liest && daheim(host.replace(/:\d+$/, ''))) return gib(200, { 'Content-Type': 'text/plain' }, 'ok');
      if (host === V.host) { if (!liest || pfad !== '/rahmen') return gib(404, {}, ''); return gib(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': RAHMENREGEL, 'Permissions-Policy': VERBOTEN, 'Cross-Origin-Resource-Policy': 'cross-origin' }, RAHMEN); }
      if (host !== A.host) return gib(421, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Diese Adresse gehört nicht zum Builder.'); // auch gegen fremde Namen, die auf diese Maschine zeigen
      const von = r.headers.origin, site = r.headers['sec-fetch-site'];
      if (von !== undefined ? von !== A.origin : !liest) return gib(403, {}, ''); if (site && site !== 'same-origin' && !(site === 'none' && liest) && !(liest && r.headers['sec-fetch-mode'] === 'navigate' && r.headers['sec-fetch-dest'] === 'document')) return gib(403, {}, '');
      // Die Beispiele der Startseite: nur, was beim Start im Ordner lag
      if (liest && START.has(pfad)) return gib(200, { 'Content-Type': ({ js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', webp: 'image/webp', woff2: 'font/woff2' })[pfad.split('.').pop()], 'Cache-Control': 'no-cache' }, fs.readFileSync(path.join(WURZEL, pfad.slice(1))));
      const f = liest && (ALLG[pfad] || FEST[pfad]); if (f) return gib(200, { 'Content-Type': f[1] + (/^text/.test(f[1]) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache' }, fs.readFileSync(path.join(ALLG[pfad] ? WURZEL : WEB, f[0])));
      const c = kekse(r), s = wer.pruefen(c[KEKS]);
      if (pfad === '/anmelden' && r.method === 'POST') { const x = await json(r, 10000), e = await wer.anmelden({ passwort: x && x.passwort, geraet: c[GERAET], ip: ipVon(r), ua: r.headers['user-agent'] }); return e.token ? gibJson({ ok: true }, 200, { 'Set-Cookie': [keks(KEKS, e.token, wer.SITZUNG), keks(GERAET, e.geraet, wer.GERAET)] }) : gibJson(e, e.warten ? 429 : 401); }
      if (!s) { if (pfad === '/' && liest) { const n = randomBytes(18).toString('base64'); return gib(200, seitenkopf(n), ANMELDEN.replace(/<script /g, `<script nonce="${n}" `)); } return gibJson({ error: 'Bitte neu anmelden.', anmelden: true }, 401); }
      if (pfad === '/' && liest) { const [h, t] = start(s); return gib(200, h, t); }
      if (pfad === '/api/schriften' && liest) return gibJson(schriftDaten(), 200, { 'Cache-Control': 'private, max-age=86400' });
      if (pfad === '/api/ruf' && r.method === 'POST') return gibJson(await ruf(await json(r, 60 * 1024 * 1024), s));
      if (pfad === '/api/einstellungen' && r.method === 'PUT') { const x = await json(r, 40000); verlauf.einstellungenSichern(x.set, x.wiped); return gibJson({}); }
      if (pfad === '/api/import' && r.method === 'POST') { const x = await json(r, 150 * 1024 * 1024), { bericht, projekte } = verlauf.einlesen(x); if (projekte.length) { const alt = vercel.laden() || {}; vercel.sichern(Object.assign({}, alt, { projekte: [...new Set((alt.projekte || []).concat(projekte))] })); } return gibJson(bericht); }
      const m = /^\/api\/(verlauf|bild)\/([^/]+)$/.exec(pfad); if (m && KENNUNG.test(m[2])) { const id = m[2];
        if (m[1] === 'verlauf') {
          if (liest) { const x = verlauf.holen(id); return gibJson({ eintrag: Object.assign({}, x.eintrag, { rev: undefined }), rev: x.rev, bilder: (x.eintrag.bilder || []).map(b => { try { return verlauf.bild(b); } catch (e) { return null; } }).filter(Boolean) }); }
          if (r.method === 'PUT') { const x = await json(r, 40 * 1024 * 1024); if (!x.eintrag || String(x.eintrag.id) !== id) throw klar('Ungültige Kennung.', 400); return gibJson(verlauf.sichern(x.eintrag, { basis: x.basis })); }
          if (r.method === 'DELETE') { verlauf.loeschen(id); return gibJson({}); }
        } else { if (liest) { const b = verlauf.bild(id); return b ? gibJson(b) : gibJson({ error: 'Dieses Bild fehlt.' }, 404); } if (r.method === 'PUT') { const b = await json(r, 25 * 1024 * 1024); if (!b || b.id !== id) throw klar('Ungültige Kennung.', 400); verlauf.bildSichern(b); return gibJson({}); } } }
      gibJson({ error: 'Nicht gefunden.' }, 404);
    } catch (e) { if (!e.klar) console.error(r.method + ' ' + String(r.url).split('?')[0].slice(0, 80) + ':', e && e.message || e); if (!a.headersSent) gibJson({ error: e.klar ? e.message : 'Das hat nicht geklappt.', rev: e.rev }, e.status || 500, e.status === 413 ? { Connection: 'close' } : {}); else a.destroy(); }
  });
  server.requestTimeout = 10 * 60e3; server.headersTimeout = 30e3;

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on('upgrade', (r, sock, kopfteil) => {
    sock.on('error', () => {}); const nein = c => sock.end('HTTP/1.1 ' + c + ' Nein\r\nConnection: close\r\n\r\n'), s = r.headers.host === A.host && r.headers.origin === A.origin ? wer.pruefen(kekse(r)[KEKS]) : false;
    if (s === false) return nein(403); if (!s || r.url !== '/ws') return nein(s ? 404 : 401);
    wss.handleUpgrade(r, sock, kopfteil, w => {
      w.sitzung = s.id; w.folgt = new Set(); w.lebt = true; offen.add(w); w.on('close', () => offen.delete(w)); w.on('error', () => {}); w.on('pong', () => { w.lebt = true; });
      w.send(JSON.stringify({ t: 'hallo', version: o.version, verlauf: verlauf.liste(), laufend: laeufe.laufend() }));
      w.on('message', d => { let x; try { x = JSON.parse(d); } catch (e) { return; } if (x && typeof x.folge === 'string') { const id = x.folge, l = laeufe.folgen(id, Number(x.ab) || 0); if (!l) return w.send(JSON.stringify({ t: 'fertig', id, r: { error: 'Der Server wurde mitten im Bau neu gestartet. Fertige Entwürfe liegen im Verlauf.' } })); l.log.forEach(e => w.send(JSON.stringify({ t: 'e', id, nr: e.nr, m: e.m }))); if (l.fertig) w.send(JSON.stringify({ t: 'fertig', id, r: l.fertig })); else w.folgt.add(id); } });
    });
  });
  const takt = setInterval(() => offen.forEach(w => { if (!w.lebt || !wer.lebt(w.sitzung)) return w.terminate(); w.lebt = false; w.ping(); }), 25000); takt.unref();
  sicherung.starten();
  return { server, laeufe, verlauf, wer, sicherung, ende: () => { laeufe.alleAbbrechen(); clearInterval(takt); offen.forEach(w => w.terminate()); server.close(); } };
}
module.exports = { createServer };

if (require.main === module) {
  const e = process.env, version = require(path.join(WURZEL, 'package.json')).version;
  const s = createServer({ version, adresse: e.ADRESSE || 'http://localhost:8480', vorschau: e.VORSCHAU || 'http://127.0.0.1:8480', hinterTor: e.HINTER_TOR === 'ja', daten: e.DATEN || '/daten', geheim: e.GEHEIM || '/geheim', arbeit: e.ARBEIT || '/tmp/gnista', socket: e.PRUEFER_SOCKET || '/verbindung/pruefer.sock', sicherungVerlauf: e.SICHERUNG_VERLAUF || '/sicherung-verlauf', sicherungSchluessel: e.SICHERUNG_SCHLUESSEL || '/sicherung-schluessel',
    grenzen: { claude: Number(e.FREI_CLAUDE_MB) || 600, pruefen: Number(e.FREI_PRUEFEN_MB) || 1000, not: Number(e.FREI_NOT_MB) || 250 } });
  s.server.listen(Number(e.PORT) || 8480, e.LAUSCHEN || '127.0.0.1', () => console.log('Gnista Builder ' + version + ' bereit unter ' + (e.ADRESSE || 'http://localhost:8480')));
  for (const n of ['SIGTERM', 'SIGINT']) process.on(n, () => { s.ende(); setTimeout(() => process.exit(0), 500); });
}
