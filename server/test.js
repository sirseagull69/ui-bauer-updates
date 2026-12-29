// node test.js – startet den echten Server mit einem Test-Mailserver, nichts verlässt den Rechner
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), nodemailer = require('nodemailer');
const { createServer, netz64 } = require('./server'), mailserver = require('./testhilfe/mail'), SEITE = require('./testhilfe/seite');
const KEY = 'k'.repeat(40), B = 'test.de', VW = 'verwaltung.' + B, warte = ms => new Promise(r => setTimeout(r, ms));
const bis = async f => { for (let i = 0; i < 100; i++) { if (f()) return; await warte(20); } throw new Error('Zeit abgelaufen: ' + f); };
(async () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'gnista-')), ms = await mailserver(z => /weg@/.test(z) ? 550 : 250); let t = Date.now(), port;
  const neu = async (mail = ms.port) => { const s = createServer({ ordner, basis: B, schluessel: KEY, transport: nodemailer.createTransport({ host: '127.0.0.1', port: mail, ignoreTLS: true, connectionTimeout: 500 }), absender: 'formular@test.de', hosting: 'Nils Test, Weg 1, 12345 Ort', betreiberMail: 'hilfe@test.de', jetzt: () => t }); await new Promise(r => s.server.listen(0, '127.0.0.1', r)); port = s.server.address().port; return s; };
  let s = await neu();
  const hol = (host, pfad, o = {}) => new Promise((ok, nein) => { const r = http.request({ port, host: '127.0.0.1', path: pfad, method: o.method || 'GET', headers: { Host: host, 'X-Forwarded-For': o.ip || '1.2.3.4', ...o.kopf } }, a => { const d = []; a.on('data', x => d.push(x)).on('end', () => { const text = Buffer.concat(d).toString(); let j; try { j = JSON.parse(text); } catch (e) {} ok({ status: a.statusCode, kopf: a.headers, text, json: j }); }); }); r.on('error', nein); if (o.body !== undefined) r.write(o.body); r.end(); });
  const vw = (method, pfad, body, key = KEY, ip) => hol(VW, '/api/' + pfad, { method, ip, kopf: { Authorization: 'Bearer ' + key }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const A = 'baecker.' + B, ANG = { betreiber: 'Bäckerei <Muster>', strasse: 'Weg 1', ort: '50823 Köln', email: 'info@muster.de' };
  const senden = async (felder, o = {}) => { const m = o.marke || (await hol(o.host || A, '/_gnista/kontakt', { ip: o.ip })).json.marke; t += o.warten === undefined ? 4000 : o.warten; return hol(o.host || A, '/_gnista/kontakt', { method: 'POST', ip: o.ip, kopf: { 'Content-Type': 'application/json', Origin: 'https://' + (o.von || o.host || A) }, body: JSON.stringify({ marke: m, felder, leer: o.leer || '' }) }); };
  const FELDER = [{ label: 'Name', wert: 'Eva Ö' }, { label: 'E-Mail', wert: 'eva@kundin.de', art: 'email' }, { label: 'Nachricht\r\nBcc: x@y.de', wert: 'Eine Torte\nfür Samstag' }];

  // Verwaltung
  assert.equal((await vw('GET', 'seiten', undefined, 'falsch', '9.9.9.9')).status, 401);
  for (let i = 0; i < 9; i++) await vw('GET', 'seiten', undefined, 'falsch', '9.9.9.9');
  assert.equal((await vw('GET', 'seiten', undefined, KEY, '9.9.9.9')).status, 429, 'nach zehn falschen Schlüsseln ist Pause');
  assert.equal((await vw('GET', 'seiten')).status, 200); assert.equal((await hol(VW, '/')).status, 200);
  assert.equal((await vw('PUT', 'seiten/verwaltung', SEITE())).status, 400); assert.equal((await vw('PUT', 'seiten/..%2f..', SEITE())).status, 404); assert.equal((await vw('PUT', 'seiten/x', 'kein html')).status, 400);
  let r = await vw('PUT', 'seiten/baecker', SEITE()); assert.equal(r.status, 200); assert.equal(r.json.online, false); assert.equal(r.json.formular, true); assert.equal(r.json.bereit, false);
  const vorschau = new URL(r.json.vorschau);
  // Vor dem Freischalten sieht niemand etwas, nur der Vorschau-Link öffnet
  assert.equal((await hol(A, '/')).status, 404); assert.equal((await hol(A, '/_gnista/kontakt')).status, 404); assert.equal((await hol(A, '/?vorschau=falsch')).status, 404);
  let v = await hol(A, vorschau.pathname + vorschau.search); assert.equal(v.status, 302); assert.equal((await hol(A, '/', { kopf: { Cookie: v.kopf['set-cookie'][0].split(';')[0] } })).status, 200);
  assert.match((await vw('PATCH', 'seiten/baecker', { online: true })).json.error, /Impressum.*Anfragen/s);
  assert.equal((await vw('PATCH', 'seiten/baecker', { empfaenger: 'a@b.de, c@d.de' })).status, 400, 'nur eine Adresse');
  assert.equal((await vw('PATCH', 'seiten/baecker', { empfaenger: 'chef@muster.de', angaben: ANG, domains: ['https://www.Muster-Brot.de/'] })).status, 200);
  assert.equal((await vw('PATCH', 'seiten/baecker', { online: true })).json.online, true);
  // Ausliefern
  r = await hol(A, '/'); assert.equal(r.status, 200); assert.match(r.text, /<head><script src="\/_gnista\/kontakt\.js">/); assert.match(r.text, /href="\/impressum"/); assert.match(r.kopf['content-security-policy'], /default-src 'none'/); assert.equal(r.kopf['set-cookie'], undefined);
  assert.match(r.kopf['cache-control'], /no-transform/); assert.equal((await hol(A, '/', { kopf: { 'Accept-Encoding': 'gzip, br' } })).kopf['content-encoding'], 'gzip');
  { const h = await hol(A, '/impressum?a=1', { kopf: { 'X-Forwarded-Proto': 'http' } }); assert.equal(h.status, 308); assert.equal(h.kopf.location, 'https://' + A + '/impressum?a=1'); assert.equal((await hol(A, '/', { kopf: { 'X-Forwarded-Proto': 'https' } })).status, 200); }
  assert.equal((await hol(A, '/', { kopf: { 'If-None-Match': r.kopf.etag } })).status, 304);
  assert.equal((await hol('muster-brot.de:443', '/')).status, 200); r = await hol('www.muster-brot.de', '/x?y=1'); assert.equal(r.status, 301); assert.equal(r.kopf.location, 'https://muster-brot.de/x?y=1');
  assert.equal((await hol('fremd.de', '/')).status, 404); assert.equal((await hol(A, '/../../geheim')).status, 404); assert.equal((await hol(A, '/api/seiten')).status, 404);
  r = await hol(A, '/impressum'); assert.match(r.text, /Bäckerei &lt;Muster&gt;/); assert.match(r.text, /https:\/\/test\.de\/melden/); assert.match((await hol(A, '/datenschutz')).text, /Kontaktformular/);
  assert.match((await hol(B, '/melden')).text, /hilfe@test\.de/);
  // Zertifikate nur für bekannte Adressen, und die Frage geht nur von innen
  const innen = p => new Promise(ok => http.get({ port, host: '127.0.0.1', path: p }, a => { a.resume(); ok(a.statusCode); }));
  assert.equal(await innen('/_gnista/darf?domain=' + A), 200); assert.equal(await innen('/_gnista/darf?domain=muster-brot.de'), 200); assert.equal(await innen('/_gnista/darf?domain=x.test.de'), 404); assert.equal((await hol('x', '/_gnista/darf?domain=' + A)).status, 404);

  // Senden
  r = await senden(FELDER); assert.deepEqual([r.status, r.json], [200, { ok: true }]); await bis(() => ms.mails.length === 1 && !s.post.offen().anzahl);
  const m = ms.mails[0]; assert.deepEqual(m.an, ['chef@muster.de']); assert.match(m.roh, /^Reply-To: eva@kundin\.de$/m); assert.doesNotMatch(m.roh, /^Bcc:/m); assert.match(m.roh, /^From: .*<formular@test\.de>$/m);
  assert.equal(fs.readdirSync(path.join(ordner, 'warteschlange')).length, 0, 'zugestellt heißt gelöscht');
  // Spam und Missbrauch
  const marke = (await hol(A, '/_gnista/kontakt')).json.marke;
  assert.equal((await senden(FELDER, { marke, warten: 100, ip: '2.0.0.1' })).status, 400, 'zu schnell'); assert.equal((await senden(FELDER, { marke, ip: '2.0.0.1' })).status, 200); assert.equal((await senden(FELDER, { marke, ip: '2.0.0.1' })).status, 400, 'Marke gilt einmal');
  assert.equal((await senden(FELDER, { marke: '1.a.b' })).status, 400); assert.equal((await senden(FELDER, { leer: 'x' })).status, 400); assert.equal((await senden(FELDER, { von: 'boese.de' })).status, 403); assert.equal((await senden([{ label: 'a', wert: 'http://a http://b http://c http://d' }])).status, 400); assert.equal((await senden([])).status, 400); assert.equal((await senden([null, 3, { wert: {} }])).status < 500, true);
  assert.equal((await hol(A, '/_gnista/kontakt', { method: 'POST', kopf: { 'Content-Type': 'application/json', Origin: 'https://' + A }, body: 'x'.repeat(70000) })).status, 413);
  for (let i = 0; i < 4; i++) await senden(FELDER, { ip: '3.0.0.1' }); assert.equal((await senden(FELDER, { ip: '3.0.0.1' })).status, 200);
  assert.equal((await senden(FELDER, { ip: '3.0.0.1' })).status, 429); assert.equal((await senden(FELDER, { ip: '7.7.7.7, 3.0.0.1' })).status, 429, 'erfundene Adressen davor helfen nicht'); t += 36e5; assert.equal((await senden(FELDER, { ip: '3.0.0.1' })).status, 200);
  assert.equal(netz64('2a01:4f8::1'), netz64('2a01:4f8:0:0:9::7')); assert.notEqual(netz64('2a01:4f8:1::1'), netz64('2a01:4f8:2::1'));
  await bis(() => !s.post.offen().anzahl);

  // Mailserver weg: Die Anfrage bleibt, übersteht einen Neustart und geht danach genau einmal raus
  const vorher = ms.mails.length; await new Promise(r => { s.server.close(r); s.server.closeAllConnections(); }); s = await neu(1);
  assert.equal((await senden(FELDER, { ip: '4.0.0.1' })).status, 200); await bis(() => s.post.offen().fehler); assert.equal((await vw('GET', 'seiten')).json.seiten[0].wartet, 1);
  await new Promise(r => { s.server.close(r); s.server.closeAllConnections(); }); s = await neu(); await bis(() => ms.mails.length === vorher + 1 && !s.post.offen().anzahl); await Promise.all([s.post.schicke(true), s.post.schicke(true)]); assert.equal(ms.mails.length, vorher + 1);
  // Falsche Empfängeradresse: bleibt liegen, bis sie berichtigt ist
  await vw('PATCH', 'seiten/baecker', { empfaenger: 'weg@muster.de' }); await senden(FELDER, { ip: '5.0.0.1' }); await bis(() => s.post.offen().fehler); await vw('PATCH', 'seiten/baecker', { empfaenger: 'neu@muster.de' }); await bis(() => !s.post.offen().anzahl); assert.deepEqual(ms.mails.at(-1).an, ['neu@muster.de']);

  // Neue Fassung: Eine unfertige ersetzt nie die öffentliche
  r = await vw('PUT', 'seiten/baecker', SEITE('<p>Tel. [TELEFON]</p>')); assert.equal(r.status, 400); assert.match(r.json.error, /\[TELEFON\]/); assert.doesNotMatch((await hol(A, '/')).text, /TELEFON/);
  assert.equal((await vw('PUT', 'seiten/baecker', SEITE('<p>NEU</p>'))).status, 200); assert.match((await hol(A, '/')).text, /NEU/); await vw('POST', 'seiten/baecker/zurueck'); assert.doesNotMatch((await hol(A, '/')).text, /NEU/);
  assert.match((await vw('PUT', 'seiten/tot', SEITE().replace(/gnistaSenden/g, 'x'))).json.punkte.map(p => p.text).join(), /nicht mit dem Versand verbunden/);
  assert.equal((await vw('PATCH', 'seiten/tot', { domains: ['muster-brot.de'] })).status, 400, 'eine Domain gehört nur zu einer Seite');
  await vw('PATCH', 'seiten/baecker', { texte: { impressum: 'Eigener <b>Text</b>\n\nAbsatz' } }); assert.match((await hol(A, '/impressum')).text, /<p>Eigener &lt;b&gt;Text&lt;\/b&gt;<\/p><p>Absatz/);
  r = await vw('PUT', 'seiten/baecker', SEITE('<footer>[IMPRESSUM] <a href="#">[DATENSCHUTZ]</a></footer><script>var x="[IMPRESSUM]"</script>')); assert.equal(r.status, 200); r = (await hol(A, '/')).text; assert.match(r, /<footer><a href="\/impressum"[^>]*>Impressum<\/a> <a href="\/datenschutz"[^>]*>Datenschutz<\/a><\/footer>/); assert.match(r, /var x="\[IMPRESSUM\]"/); assert.doesNotMatch(r, /aria-label="Rechtliches"/);
  // Sperren wirkt sofort, Löschen nimmt alles mit
  await vw('PATCH', 'seiten/baecker', { online: false }); assert.equal((await hol(A, '/')).status, 404); assert.equal((await hol('muster-brot.de', '/')).status, 404);
  await vw('DELETE', 'seiten/baecker'); assert.equal(fs.existsSync(path.join(ordner, 'seiten', 'baecker')), false);
  s.server.close(); s.server.closeAllConnections(); ms.zu(); fs.rmSync(ordner, { recursive: true, force: true }); console.log('Alles in Ordnung');
})().catch(e => { console.error(e); process.exit(1); });
