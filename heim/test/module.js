// Prüft die Bausteine des Servers einzeln, ohne Browser und ohne Claude. Dauert wenige Sekunden: node heim/test/module.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), http = require('http');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'heim-m-')), ordner = n => { const d = path.join(T, n); fs.mkdirSync(d, { recursive: true }); return d; };
const { createVerlauf } = require('../builder/verlauf'), { createAnmeldung, passwortSetzen } = require('../builder/anmeldung'), { createSpeicher, VOLL } = require('../builder/speicher'), { createTuer, privat } = require('../builder/tuer'), { createSicherung } = require('../builder/sicherung'), { createClaude } = require('../builder/claude'), { createLaeufe } = require('../builder/laeufe'), { schreiben, lesen, geheim } = require('../builder/ablage');
const warte = ms => new Promise(r => setTimeout(r, ms)), P1 = 'data:image/webp;base64,AAAA', tests = [];
const test = (n, f) => tests.push([n, f]);

test('Anmeldung: Sperre gilt je Gerät, Sitzung läuft ab, nichts steht im Klartext da', async () => {
  const d = ordner('an'); let t = Date.now(); const weg = [], a = createAnmeldung(d, { jetzt: () => t, weg: id => weg.push(id) });
  await assert.rejects(passwortSetzen(d, 'kurz')); await passwortSetzen(d, 'richtig-langes-wort');
  const gut = await a.anmelden({ passwort: 'richtig-langes-wort', ip: '10.0.0.5', ua: 'Mozilla iPhone Safari' }); assert(gut.token && gut.geraet);
  const inhalt = fs.readdirSync(d).map(f => fs.readFileSync(path.join(d, f), 'utf8')).join(); assert(!inhalt.includes(gut.token) && !inhalt.includes(gut.geraet) && !inhalt.includes('richtig-langes'));
  let r; for (let i = 0; i < 5; i++) r = await a.anmelden({ passwort: 'falsch', ip: '10.0.0.5' }); assert(r.warten > 0); assert((await a.anmelden({ passwort: 'richtig-langes-wort', ip: '10.0.0.5' })).warten > 0, 'gesperrt auch mit richtigem Passwort');
  assert((await a.anmelden({ passwort: 'richtig-langes-wort', ip: '10.0.0.6' })).token, 'anderes Gerät kommt hinein'); assert((await a.anmelden({ passwort: 'richtig-langes-wort', ip: '10.0.0.5', geraet: gut.geraet })).token, 'bekanntes Gerät hinter derselben Adresse kommt hinein');
  t += 61e3; assert((await a.anmelden({ passwort: 'richtig-langes-wort', ip: '10.0.0.5' })).token, 'nach der Wartezeit geht es wieder');
  const viele = await Promise.all(Array.from({ length: 12 }, () => a.anmelden({ passwort: 'x', ip: '10.0.0.9' }))); assert(viele.filter(x => x.error === 'Das Passwort stimmt nicht.').length <= 5, 'gleichzeitige Versuche umgehen die Sperre nicht');
  const s = a.pruefen(gut.token); assert.equal(s.name, 'iPhone, Safari'); assert.equal(a.pruefen('quatsch'), null); a.abmelden(s.id); assert.equal(a.pruefen(gut.token), null); assert.deepEqual(weg, [s.id]);
  const neu = await a.anmelden({ passwort: 'richtig-langes-wort', ip: '10.0.0.7' }); t += 31 * 864e5; assert.equal(a.pruefen(neu.token), null, 'abgelaufen');
});
test('Verlauf: zweimal einlesen verdoppelt nichts, Weitergebautes bleibt', async () => {
  const d = ordner('ver'), v = createVerlauf(d), e = (id, x) => Object.assign({ id, name: 'N' + id, ask: 'Bau', html: '<p>' + id, bilder: ['b1'], old: [{ html: 'alt' }], alts: [{ html: 'c', name: 'C', old: [] }], issues: [] }, x);
  const ex = { art: 'gnista-export', fassung: 1, einstellungen: { hist: true }, bilder: [{ id: 'b1', voll: P1, klein: P1 }], verlauf: [e('lz1aaaaa'), e('lz2aaaaa', { online: { url: 'https://x', projekt: 'prj_1' } }), { id: 'kaputt' }] };
  let r = v.einlesen(ex); assert.deepEqual([r.bericht.neu, r.bericht.unlesbar, r.bericht.server.entwuerfe, r.bericht.server.fassungen, r.bericht.server.bilder], [2, 1, 2, 4, 1]); assert.deepEqual(r.projekte, ['prj_1']);
  r = v.einlesen(ex); assert.deepEqual([r.bericht.neu, r.bericht.schonDa, v.zahl()], [0, 2, 2]);
  v.sichern(Object.assign({}, v.holen('lz1aaaaa').eintrag, { html: '<p>hier geändert' })); ex.verlauf[0] = e('lz1aaaaa', { html: '<p>am PC geändert' }); ex.verlauf[1] = e('lz2aaaaa', { html: '<p>am PC geändert' });
  r = v.einlesen(ex); assert.deepEqual([r.bericht.daneben, r.bericht.aktualisiert, v.zahl()], [1, 1, 3]); assert.equal(v.holen('lz1aaaaa').eintrag.html, '<p>hier geändert'); r = v.einlesen(ex); assert.equal(v.zahl(), 3);
  const rev = v.revVon('lz1aaaaa'); v.sichern(e('lz1aaaaa', { html: 'neu' }), { basis: rev }); assert.throws(() => v.sichern(e('lz1aaaaa', { html: 'spät' }), { basis: rev }), x => x.status === 409);
  v.loeschen('lz1aaaaa'); assert(fs.existsSync(path.join(d, 'papierkorb/lz1aaaaa.json'))); v.aufraeumen(Date.now() + 20 * 864e5); assert(v.bild('b1'), 'Bild bleibt'); v.aufraeumen(Date.now() + 40 * 864e5); assert(!fs.existsSync(path.join(d, 'papierkorb/lz1aaaaa.json')));
  for (const id of ['../x', 'a/b', '', 'x'.repeat(80)]) assert.throws(() => v.sichern(e(id))); assert.throws(() => v.einlesen({ art: 'x' })); assert.throws(() => v.bildSichern({ id: 'b9', voll: 'data:text/html,x', klein: P1 }));
  assert.equal(createVerlauf(d).zahl(), 2, 'nach Neustart noch da');
});
test('Speicher: wartet, meldet, bricht verständlich ab', async () => {
  let frei = 100; const s = createSpeicher({ frei: () => frei, takt: 10, hoechstens: 80 }), m = []; setTimeout(() => { frei = 900; }, 30); await s.genug(500, null, x => m.push(x)); assert.deepEqual(m, [true, false]);
  frei = 100; await assert.rejects(s.genug(500), x => x.message === VOLL); let v = 0; s.wache(200, () => v++); await warte(50); assert.equal(v, 1);
});
const bis = async (f, ms = 5000) => { for (const t = Date.now(); !f() && Date.now() - t < ms;) await warte(10); }; // auf das Ergebnis warten, nicht auf die Uhr: Ein langsamer Rechner braucht länger
test('Läufe: einer nach dem anderen, Speichermangel beendet mit Rettung, Neustart rettet', async () => {
  const d = ordner('lauf'), v = createVerlauf(d); let gleichzeitig = 0, max = 0, frei = 9999; const fertig = {};
  const l = createLaeufe({ ordner: d, verlauf: v, speicher: createSpeicher({ frei: () => frei, takt: 10 }), melden: (id, nr, m, r) => { if (r) fertig[id] = r; }, bauen: async ({ signal, emit }) => { max = Math.max(max, ++gleichzeitig); emit({ stage: 'draft', drafts: [{ nr: 1, name: 'Eins' }] }); emit({ stage: 'progress', nr: 1, state: 'wird geprüft', part: '<p>fertig' }); await warte(60); gleichzeitig--; if (signal.aborted) throw { message: 'Abgebrochen.', aborted: true }; return { best: { nr: 1, name: 'Eins', html: '<p>fertig' }, others: [] }; } });
  l.starten('lauf1', 'build', { ask: 'a' }); l.starten('lauf1', 'build', { ask: 'a' }); l.starten('lauf2', 'build', { ask: 'b' }); assert.equal(l.laufend().length, 2); await warte(20); assert(l.folgen('lauf2', 0).log.some(e => e.m.grund === 'schlange')); await bis(() => fertig.lauf1 && fertig.lauf2); assert.equal(max, 1); assert.equal(v.zahl(), 2); assert(fertig.lauf1.rev);
  l.starten('lauf3', 'build', { ask: 'c' }); await warte(20); frei = 10; await bis(() => fertig.lauf3); assert(fertig.lauf3.error.startsWith(VOLL) && /Meine Projekte/.test(fertig.lauf3.error)); assert.equal(v.zahl(), 3); frei = 9999;
  schreiben(path.join(d, 'rettung.json'), JSON.stringify({ id: 'lzrett', ask: 'x', bilder: [], entwuerfe: [{ nr: 1, name: 'R', html: '<p>r' }] })); createLaeufe({ ordner: d, verlauf: v, speicher: createSpeicher(), bauen: async () => {} }); assert.equal(v.holen('lzrett').eintrag.name, 'R');
  assert.throws(() => l.starten('lauf4', 'edit', { ziel: 'lzrett', html: 'veraltet', wish: 'w' }), x => x.status === 409);
});
test('Tür: nur Claude, Wikimedia, Vercel, nie ins Heimnetz', async () => {
  const dnsda = { 'api.anthropic.com': '160.79.104.10', 'upload.wikimedia.org': '192.168.2.1', 'x.vercel.app': '76.76.21.21', 'ole.home.arpa': '192.168.2.21' }, t = createTuer({ aufloesen: async h => dnsda[h] || '1.1.1.1' });
  assert(await t.ziel('api.anthropic.com', 443)); assert(await t.ziel('x.vercel.app', 443));
  for (const [h, p] of [['upload.wikimedia.org', 443], ['api.anthropic.com', 80], ['ole.home.arpa', 443], ['192.168.2.21', 443], ['example.com', 443], ['api.anthropic.com.evil.de', 443], ['a.b.vercel.app', 443], ['127.0.0.1', 443]]) assert.equal(await t.ziel(h, p), null, h);
  for (const ip of ['192.168.2.21', '10.1.1.1', '172.17.0.1', '127.0.0.1', '169.254.1.1', '::1', 'fe80::1', 'fd00::1', '::ffff:192.168.2.1', 'quatsch']) assert(privat(ip), ip); assert(!privat('1.1.1.1'));
  await new Promise(r => t.server.listen(0, '127.0.0.1', r)); const zeile = await new Promise(ja => { const s = net.connect(t.server.address().port, '127.0.0.1', () => s.write('CONNECT 192.168.2.1:443 HTTP/1.1\r\nHost: x\r\n\r\n')); s.on('data', x => ja(String(x))); }); assert(/ 403 /.test(zeile)); t.server.close(); t.server.closeAllConnections();
});
test('HTTPS: gibt die echte Adresse weiter, WebSocket geht durch, Fremde kommen nicht herein', async () => {
  const { createHttps, heimisch } = require('../builder/tuer'), { execFileSync } = require('child_process'), https = require('https'), http = require('http'), { WebSocketServer, WebSocket } = require('../builder/node_modules/ws'), d = ordner('tls');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2', '-subj', '/CN=t', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', d + '/k', '-out', d + '/z'], { stdio: 'ignore' }); const cert = fs.readFileSync(d + '/z'), z = { key: fs.readFileSync(d + '/k'), cert, host: '127.0.0.1' }, los = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
  const innen = http.createServer((q, a) => { let n = 0; q.on('data', x => { n += x.length; }); q.on('end', () => a.end(JSON.stringify({ x: q.headers['x-forwarded-for'], host: q.headers.host, n }))); }), ws = new WebSocketServer({ noServer: true }); innen.on('upgrade', (q, s, k) => q.url === '/ws' ? ws.handleUpgrade(q, s, k, w => w.on('message', m => w.send('zurück ' + m))) : s.end('HTTP/1.1 403 Nein\r\nConnection: close\r\n\r\n'));
  z.port = await los(innen); const offen = createHttps(z), zu = createHttps(Object.assign({}, z, { nah: () => false })), p = await los(offen), pz = await los(zu);
  const hol = port => new Promise((ja, nein) => { const r = https.request({ host: '127.0.0.1', port, ca: cert, method: 'POST', agent: false, headers: { 'X-Forwarded-For': '8.8.8.8' } }, a => { let t = ''; a.on('data', x => { t += x; }); a.on('end', () => ja(JSON.parse(t))); }); r.on('error', nein); r.end(Buffer.alloc(3e6)); });
  assert.deepEqual(await hol(p), { x: '127.0.0.1', host: '127.0.0.1:' + p, n: 3e6 }); await assert.rejects(hol(pz));
  const w = new WebSocket('wss://127.0.0.1:' + p + '/ws', { ca: cert }); assert.equal(await new Promise((ja, nein) => { w.on('error', nein); w.on('open', () => w.send('hallo')); w.on('message', m => ja(String(m))); }), 'zurück hallo'); w.close();
  await assert.rejects(new Promise((ja, nein) => { const f = new WebSocket('wss://127.0.0.1:' + p + '/fremd', { ca: cert }); f.on('open', ja); f.on('error', nein); }), /403/);
  assert(heimisch('192.168.2.9') && heimisch('::ffff:172.18.0.1') && !heimisch('8.8.8.8') && !heimisch('2a01::1') && !heimisch('')); for (const s of [offen, zu, innen]) { s.close(); s.closeAllConnections(); }
});
test('Sicherung: Verlauf und Schlüssel getrennt, höchstens so viele wie eingestellt', async () => {
  const d = ordner('sd'), g = ordner('sg'); fs.writeFileSync(d + '/a.json', 'verlauf'); fs.writeFileSync(g + '/claude.json', 'schluessel'); let tag = 1; const s = createSicherung({ daten: d, geheim: g, zielVerlauf: T + '/zv', zielSchluessel: T + '/zs', behalten: 3, jetzt: () => new Date(2027, 0, tag, 4) });
  assert(s.faellig()); for (; tag <= 5; tag++) assert.deepEqual(await s.machen(), {}); assert.equal(fs.readdirSync(T + '/zv').length, 3); assert.equal(fs.readdirSync(T + '/zs').length, 3);
  const { execFileSync } = require('child_process'), l = f => String(execFileSync('tar', ['-tzf', f])); assert(!/claude/.test(l(T + '/zv/verlauf-2027-01-05.tar.gz'))); assert(/claude/.test(l(T + '/zs/schluessel-2027-01-05.tar.gz')));
});
test('Ablage: Schlüssel liegen verschlüsselt und nur für den Dienst lesbar', async () => { const d = ordner('ab'), g = geheim(d, 'vercel'); g.sichern({ key: 'supergeheim' }); assert.deepEqual(g.laden(), { key: 'supergeheim' }); for (const f of fs.readdirSync(d)) { assert(!fs.readFileSync(path.join(d, f)).includes('supergeheim')); assert.equal(fs.statSync(path.join(d, f)).mode & 0o77, 0); } });
test('Claude: kein fremder Zugang in der Umgebung, Schlüssel nur an den einen Prozess', async () => {
  const d = ordner('cl'); process.env.ANTHROPIC_API_KEY = 'x'; let u; const c = createClaude(d, { starten: o => { u = o.umgebung; return { promise: Promise.resolve({ text: 'ok' }), kill() {} }; } }); assert(!process.env.ANTHROPIC_API_KEY); assert(/heim\.sh claude/.test((await c.lauf({}).promise).error)); schreiben(d + '/claude.json', JSON.stringify({ token: 'tok', seit: 1 })); await c.lauf({}).promise; assert.equal(u.CLAUDE_CODE_OAUTH_TOKEN, 'tok'); assert(!('CLAUDE_CODE_OAUTH_TOKEN' in process.env)); assert(!JSON.stringify(c.status()).includes('tok"'));
});
test('Abbrechen beendet Claude samt Kindprozessen', async () => {
  const b = ordner('bin'), f = T + '/kind.pid'; fs.writeFileSync(b + '/claude', '#!/bin/sh\nsleep 300 &\necho $! > ' + f + '\nwait\n', { mode: 0o755 }); const alt = process.env.PATH; process.env.PATH = b + ':' + alt; const { runClaude } = require('../../runner'); fs.writeFileSync(T + '/s', 'x'); const r = runClaude({ input: 'x', sysFile: T + '/s', cwd: T }); for (let i = 0; i < 40 && !fs.existsSync(f); i++) await warte(50); process.env.PATH = alt; const pid = Number(fs.readFileSync(f)); r.kill(); await r.promise; await warte(200);
  let lebt = true; try { lebt = !/^State:\s+Z/m.test(fs.readFileSync('/proc/' + pid + '/status', 'utf8')); } catch (e) { lebt = false; } assert(!lebt);
});
(async () => { let schlecht = 0; for (const [n, f] of tests) try { await f(); console.log('ok     ' + n); } catch (e) { schlecht++; console.log('FEHLER ' + n + '\n' + (e.stack || JSON.stringify(e))); } fs.rmSync(T, { recursive: true, force: true }); console.log(schlecht ? schlecht + ' von ' + tests.length + ' fehlgeschlagen' : 'Alle ' + tests.length + ' bestanden'); process.exit(schlecht ? 1 : 0); })();
