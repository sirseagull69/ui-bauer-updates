/* Die Leitung: zeigt die beiden Oberflächen und nimmt Aufträge an. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {L, merk, Hinweis, HINTEN, ENDUNG, SCHEMA, SERVER, voll, netzadresse, app, NAME, ORT, FRUEHER} from './lager.js';
import {tor, torWach} from './tor.js';
import * as tuer from './tuer.js';
import {warte, still} from './docker.js';
import * as heimnetz from './heimnetz.js';
import * as zert from './zert.js';
import * as valv from './valv.js';
import * as smedja from './smedja.js';
import * as umzug from './umzug.js';
import * as updates from './updates.js';
import {zeilen as verlauf} from './mitschrift.js';
import {fotos, fotoDatei, fotoNeu} from './foto.js';
const UI = '/oberflaeche', TYP = {html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8', woff2:'font/woff2', svg:'image/svg+xml'}, HOSTS = {[voll(ORT.smedja) + HINTEN]:'smedja', [voll(ORT.valv) + HINTEN]:'valv'}, ALT = new Set(FRUEHER.map(n => voll(n) + HINTEN));
/* Texte, die auf dem PC anders lauten als auf dem Server */
const WORT = {fuss:SERVER ? 'Läuft auf deinem Server. Aus dem Internet kommt niemand heran.' : 'Läuft nur auf diesem PC. Aus dem Internet kommt niemand heran.', auf:SERVER ? 'mit einer Eintrittskarte von deinem Server' : 'über das Symbol „' + NAME.smedja + ' und Valv starten“ auf deinem PC', endung:ENDUNG, schema:SCHEMA, ole:NAME.smedja, ort:SERVER ? 'server' : 'pc'};
/* Reißt die Verbindung ab, fragt die Seite mit derselben Nummer nochmal. Ausgeführt wird trotzdem nur einmal */
const schon = new Map();
function einmal(was, nr, tun){ if (!/^[\w-]{16,64}$/.test(nr || '')) return tun(); const k = was + nr; if (!schon.has(k)){ const lauf = Promise.resolve().then(tun), weg = () => setTimeout(() => schon.delete(k), 120000).unref(); schon.set(k, lauf); lauf.then(weg, weg); } return schon.get(k); }
async function koerper(q, hoechstens = 2e6){ let n = 0; const l = []; for await (const d of q){ n += d.length; if (n > hoechstens) throw new Hinweis('Das ist zu groß.'); l.push(d); } try { const o = JSON.parse(Buffer.concat(l).toString() || '{}'); if (o && typeof o === 'object') return o; } catch {} throw new Hinweis('Das hat die Leitung nicht verstanden.'); }
const D = w => valv.finde(w.id), A = w => smedja.finde(w.id), F = w => smedja.fassung(w.id);
/* Was die Oberfläche tun darf. Jeder Auftrag ist hier einmal aufgezählt. */
const TUN = {
  getan:w => { if (['weg', 'fuellen'].includes(w.k)){ L.getan[w.k] = !!w.wert; merk(); } },
  'app-auftrag':() => ({auftrag:smedja.auftrag()}), 'app-neu':async w => ({fassung:(await smedja.neu(w)).id}), 'app-fassung':w => ({fassung:smedja.starte(A(w), w.text, w.eingang, null, {putzt:!!w.putzt}).id}), 'app-nochmal':w => ({fassung:smedja.nochmal(F(w)).id}), 'app-anhalten':w => smedja.anhalten(F(w)), 'app-dateien':w => smedja.dateien(A(w)), 'app-einfuegen':w => ({fassung:smedja.einfuegen(A(w), w.datei, w.inhalt, w.text, !!w.putzt).id}), 'app-alte-weg':async w => ({weg:await smedja.alteWeg(A(w))}), 'app-alte-wieder':w => smedja.alteWieder(A(w), w.fassungen), 'app-fassung-weg':w => smedja.fassungWeg(F(w)), 'app-fassung-wieder':w => smedja.fassungWieder(F(w)), 'app-zurueck':async w => ({fassung:(await smedja.zurueckholen(F(w))).id}),
  'app-verbinden':w => smedja.verbinden(A(w), !!w.an), 'app-geheimnis':w => smedja.geheimnis(A(w), w.name, w.wert), 'app-geheimnis-weg':w => smedja.geheimnis(A(w), w.name, null), 'app-zeigen':w => ({wert:(smedja.geheimnisse(A(w)).find(v => v[0] === w.name) || [])[1] ?? ''}), 'app-bild-neu':w => { const a = A(w), f = L.fassungen.find(f => f.p === a.kern && f.stand === 'online'); if (f) fotoNeu(f); }, 'app-aus':w => smedja.ausschalten(A(w), !!w.aus), 'app-speicher':w => smedja.speicherVon(A(w), w.mb), 'app-weg':w => smedja.loeschen(A(w)), 'app-wieder':w => smedja.wiederDa(w.id),
  'app-heimnetz':w => heimnetz.erlauben(A(w), w.ziel, !!w.an),
  'umzug-bauen':() => umzug.bauen(), 'umzug-suchen':() => umzug.suchen(), 'umzug-aendern':() => umzug.aendern(), 'umzug-fertig':() => umzug.fertig(),
  'updates-suchen':() => updates.suchen(), 'updates-holen':w => updates.holen(w.teil), 'updates-zurueck':w => updates.zurueck(w.teil), 'updates-auto':w => updates.auto(!!w.an),
  'adresse-neu':w => smedja.adresseNeu(w.name, w.id), 'adresse-weg':w => smedja.adresseWeg(w.name),
  'db-neu':async w => { const d = await valv.anlegen(w.name, w.verbinden), a = app(d.id); if (a && d.verbunden) await smedja.neuStarten(a); return {id:d.id}; },
  'db-verbinden':async w => { const d = D(w), a = app(d.id); d.verbunden = !!w.an; merk(); if (a) await smedja.neuStarten(a); },
  'db-sichern':async w => { for (const d of w.id ? [D(w)] : L.dbs.filter(d => !d.geloescht)) await valv.sichern(d); L.passiert.unshift([Date.now(), w.id || '', w.id ? D(w).name : 'Alle Datenbanken', 'Von Hand gesichert']); merk(); },
  'db-einlesen':async w => { const d = await valv.einlesen(String(w.kern), w.wann), a = app(d.id); if (a) await smedja.neuStarten(a).catch(() => {}); return {id:d.id}; }, 'db-zurueckspielen':w => valv.zurueckspielen(D(w), w.wann), 'db-schluessel':async w => { const d = D(w); await valv.neuerSchluessel(d); const a = d.verbunden && app(d.id); if (a) await smedja.neuStarten(a); }, 'db-speicher':w => valv.speicherVon(D(w), w.mb), 'db-platte':w => valv.platteSetzen(D(w), w.mb), 'db-zeigen':w => ({wert:valv.ausweis(D(w), 'service_role')}), 'db-ganz-weg':w => valv.sofortWeg(String(w.kern), w.kopien === true), 'db-weg':async w => { const d = D(w); await valv.loeschen(d); const a = d.verbunden && app(d.id); if (a) await smedja.neuStarten(a).catch(() => {}); }, 'db-wieder':async w => { await valv.zurueckholen(w.id, w.kern); const a = app(w.id); if (a && D(w).verbunden) await smedja.neuStarten(a).catch(e => console.error(e.message)); },
  'tab-zeilen':w => valv.zeilen(D(w), w.tabelle, w.suche, w.ab), 'tab-neu':async w => ({tabelle:await valv.tabelleNeu(D(w), w.name, w.spalten)}), 'zeile-neu':w => valv.zeileNeu(D(w), w.tabelle, w.werte), 'zeile-aendern':w => valv.zeileAendern(D(w), w.tabelle, w.schluessel, w.werte), 'zeile-weg':async w => ({zeile:await valv.zeileWeg(D(w), w.tabelle, w.schluessel)}), 'zeile-zurueck':w => valv.zeileZurueck(D(w), w.tabelle, w.zeile), abfrage:w => valv.abfrage(D(w), w.sql),
  leute:async w => ({leute:await valv.leute(D(w))}), einladen:w => valv.einladen(D(w), w), ausladen:w => valv.ausladen(D(w), w.wer), weg:w => valv.weg(D(w), w.an), offen:w => valv.offen(D(w), w.an),
  ordner:async w => ({ordner:await valv.ordner(D(w))}), 'ordner-neu':w => valv.ordnerNeu(D(w), w.name, w.offen), 'ordner-offen':async w => { await valv.ordnerOffen(D(w), w.ordner, w.offen); }, dateien:async w => ({dateien:await valv.dateien(D(w), w.ordner)}), 'datei-weg':async w => { await valv.dateiWeg(D(w), w.ordner, w.datei); }
};
/* Davor fragt die Tür auf dem Server noch einmal nach dem Passwort */
const HEIKEL = new Set(['app-weg', 'db-weg', 'db-ganz-weg', 'app-zeigen', 'db-zeigen']);
const LESEN = new Set(['tab-zeilen', 'leute', 'ordner', 'dateien', 'app-zeigen', 'db-zeigen', 'app-auftrag', 'app-dateien', 'getan', 'umzug-suchen', 'updates-suchen', 'updates-holen', 'updates-zurueck', 'updates-auto']);
/* Was gerade nicht gestört werden darf. Danach fragt der Dienst für Updates, bevor er Ole kurz ausschaltet */
let arbeit = 0;
const beschaeftigt = async tun => { arbeit++; try { return await tun(); } finally { arbeit--; } };
const schick = (a, s, o) => { a.writeHead(s, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'}); a.end(JSON.stringify(o ?? {})); };
const stand = async p => ({...(p === 'valv' ? await valv.stand() : {...smedja.stand(), umzug:umzug.stand()}), passiert:L.passiert.slice(0, 8), getan:{anlegen:(p === 'valv' ? L.dbs : L.apps).some(x => !x.geloescht), verbinden:L.dbs.some(d => !d.geloescht && d.verbunden && app(d.id)), adresse:L.adressen.length > 0, fuellen:!!L.getan.fuellen, weg:!!L.getan.weg}, links:{smedja:'/weiter?zu=smedja', valv:'/weiter?zu=valv'}});
/* Feste Dateien gepackt ausliefern und beim zweiten Mal nur sagen, dass sich nichts geändert hat. Gemerkt je Datei, bis sie sich auf der Platte ändert */
const fertigeDateien = new Map(), datei = d => { const t = fs.statSync(d), stand = t.mtimeMs + '-' + t.size, da = fertigeDateien.get(d); if (da?.stand === stand) return da; const ganz = fs.readFileSync(d), b = {stand, ganz, klein:gzipSync(ganz), marke:'"' + createHash('sha256').update(ganz).digest('base64url').slice(0, 22) + '"'}; fertigeDateien.set(d, b); return b; };
const server = http.createServer(async (q, a) => {
  const u = new URL(q.url, 'http://x'), P = HOSTS[(q.headers.host || '').toLowerCase()];
  a.setHeader('X-Content-Type-Options', 'nosniff'); a.setHeader('X-Frame-Options', 'DENY'); a.setHeader('Referrer-Policy', 'no-referrer'); a.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  try {
    if (u.pathname === '/gesund') return schick(a, 200, {});
    if (u.pathname === '/ruhig') return /^(::ffff:)?127\.0\.0\.1$/.test(q.socket.remoteAddress) ? schick(a, arbeit || umzug.ruhe.an || L.fassungen.some(f => f.stand === 'laeuft') ? 409 : 200, {}) : schick(a, 404, {fehler:'Gibt es nicht.'});
    /* Nur für das Einpacken auf dem PC und nur aus diesem Container heraus. Das Tor kommt immer von außen */
    if (u.pathname.startsWith('/umzug/')){ if (!/^(::ffff:)?127\.0\.0\.1$/.test(q.socket.remoteAddress) || q.method !== 'POST') return schick(a, 404, {fehler:'Gibt es nicht.'}); if (u.pathname === '/umzug/zurueck'){ await umzug.zurueck(); return schick(a, 200, {}); } return schick(a, 200, await umzug.vorbereiten()); }
    /* Unter dem alten Namen geht es zur neuen Adresse. Wer dort schon drin war, bleibt drin */
    if (ALT.has((q.headers.host || '').toLowerCase())){ if (u.pathname.startsWith('/api/') || q.method !== 'GET') return schick(a, 401, {fehler:'Dieses Programm heißt jetzt ' + NAME.smedja + '. Lade die Seite einmal neu.', zu:true}); a.writeHead(302, {Location:netzadresse(ORT.smedja) + (u.pathname !== '/eintritt' && tuer.fertig(tuer.drin(q)) ? '/eintritt?karte=' + tuer.karte(tuer.drin(q)) : u.pathname + u.search), 'Cache-Control':'no-store'}); return a.end(); }
    if (!P) return schick(a, 404, {fehler:'Diese Adresse gibt es hier nicht.'});
    if (u.pathname === '/eintritt'){ const c = tuer.einlass(u.searchParams.get('karte'), q); if (c) a.setHeader('Set-Cookie', c); a.writeHead(200, {'Content-Type':TYP.html, 'Cache-Control':'no-store'}); return a.end('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/"><title>Gleich da</title>'); }
    if (u.pathname === '/favicon.ico'){ a.writeHead(302, {Location:'/favicon.svg'}); return a.end(); }
    const wer = tuer.drin(q), drin = tuer.fertig(wer), f = u.pathname === '/' ? (drin ? '/index.html' : '/zu.html') : u.pathname;
    if (q.method === 'GET' && /^\/(gnista\/)?[\w-]+\.(html|css|js|woff2|svg)$/.test(f)){ const d = path.join(UI, f === '/favicon.svg' ? '/favicon-' + P + '.svg' : f); if (!fs.existsSync(d)) return schick(a, 404, {fehler:'Gibt es nicht.'}); if (f === '/index.html' && SERVER) a.setHeader('Set-Cookie', tuer.verlaengern(q)); const e = f.split('.').pop(); a.setHeader('Content-Type', TYP[e]); a.setHeader('Cache-Control', e === 'woff2' ? 'max-age=31536000' : 'no-cache');
      if (e === 'html'){ a.writeHead(200); return a.end(fs.readFileSync(d, 'utf8').replaceAll('{{produkt}}', P).replaceAll('{{zeichen}}', () => fs.readFileSync(path.join(UI, 'zeichen-' + P + '.svg'), 'utf8').trim()).replaceAll('{{name}}', NAME[P]).replaceAll('{{tuer}}', !SERVER ? 'symbol' : tuer.gesetzt() ? 'passwort' : wer ? 'festlegen' : 'karte').replace(/\{\{(\w+)\}\}/g, (x, k) => WORT[k] ?? x)); }
      const b = datei(d), klein = /\bgzip\b/.test(q.headers['accept-encoding'] || ''); a.setHeader('ETag', b.marke); a.setHeader('Vary', 'Accept-Encoding'); if (q.headers['if-none-match'] === b.marke){ a.writeHead(304); return a.end(); } if (klein) a.setHeader('Content-Encoding', 'gzip'); a.writeHead(200); return a.end(klein ? b.klein : b.ganz); }
    /* Änderungen nur von der eigenen Seite, nie von einer fremden Website aus */
    const eigen = q.headers.origin === SCHEMA + '://' + q.headers.host && (!q.headers['sec-fetch-site'] || q.headers['sec-fetch-site'] === 'same-origin');
    if (SERVER && q.method === 'POST' && ['/api/anmelden', '/api/passwort'].includes(u.pathname)){
      if (!eigen) return schick(a, 403, {fehler:'Das kam nicht von dieser Seite.'});
      const w = await koerper(q, 4000); if (u.pathname === '/api/anmelden') a.setHeader('Set-Cookie', await tuer.anmelden(w.passwort, q)); else if (!wer) return schick(a, 401, {fehler:'Hol dir zuerst eine neue Eintrittskarte vom Server.', zu:true}); else await tuer.setzen(wer, w, q);
      return schick(a, 200, {});
    }
    if (!drin) return schick(a, 401, {fehler:SERVER ? 'Öffne ' + NAME.smedja + ' und Valv mit einer Eintrittskarte von deinem Server.' : 'Öffne ' + NAME.smedja + ' und Valv über das Startsymbol auf deinem PC.', zu:true});
    if (q.method === 'GET'){
      if (u.pathname === '/api/stand') return schick(a, 200, await stand(P));
      if (SERVER && u.pathname === '/api/geraete') return schick(a, 200, {geraete:tuer.liste(wer), darf:tuer.darfSetzen(wer)});
      if (u.pathname === '/api/updates') return schick(a, 200, {updates:updates.stand()});
      if (u.pathname === '/api/foto'){ const d = fotoDatei(u.searchParams.get('id'), u.searchParams.get('art')); if (!d) return schick(a, 404, {fehler:'Dazu gibt es kein Bild.'}); a.writeHead(200, {'Content-Type':'image/jpeg', 'Content-Length':fs.statSync(d).size, 'Cache-Control':'private, max-age=31536000, immutable'}); return await pipeline(fs.createReadStream(d), a); }
      if (u.pathname === '/api/lage') return schick(a, 200, {text:valv.tut.text});
      if (u.pathname === '/api/verlauf'){ const nach = Number(u.searchParams.get('nach')) || 0, an = new Map(L.apps.filter(x => !x.geloescht).map(x => [x.kern, x.id])); return schick(a, 200, {zeilen:verlauf.filter(z => z.nr > nach && an.has(z.p)).slice(-200).map(z => ({...z, p:an.get(z.p)}))}); }
      if (u.pathname === '/weiter'){ const z = u.searchParams.get('zu') === 'valv' ? 'valv' : 'smedja'; a.writeHead(302, {Location:netzadresse(ORT[z]) + '/eintritt?karte=' + tuer.karte(wer), 'Cache-Control':'no-store'}); return a.end(); }
      if (u.pathname === '/api/datei'){ const n = u.searchParams.get('datei'), r = await valv.dateiHolen(valv.finde(u.searchParams.get('id')), u.searchParams.get('ordner'), n); a.writeHead(200, {'Content-Type':'application/octet-stream', 'Content-Disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(n.split('/').pop()), 'Cache-Control':'no-store'}); return await pipeline(Readable.fromWeb(r.body), a); }
      return schick(a, 404, {fehler:'Gibt es nicht.'});
    }
    if (!eigen) return schick(a, 403, {fehler:'Das kam nicht von dieser Seite.'});
    if (q.method === 'PUT' && u.pathname === '/api/hochladen'){ await beschaeftigt(() => smedja.datei(u.searchParams.get('auftrag'), u.searchParams.get('pfad'), q)); return schick(a, 200, {}); }
    if (q.method === 'PUT' && u.pathname === '/api/updates-vorlage') return schick(a, 200, await updates.vorlage(q));
    if (q.method === 'PUT' && u.pathname === '/api/datei'){ const d = valv.finde(u.searchParams.get('id')); await beschaeftigt(() => valv.dateiNeu(d, u.searchParams.get('ordner'), u.searchParams.get('datei'), q.headers['content-type'], Readable.toWeb(q))); valv.frisch(d); return schick(a, 200, {}); }
    if (SERVER && q.method === 'POST' && ['/api/ja', '/api/geraet-weg', '/api/geraete-weg'].includes(u.pathname)){
      const w = await koerper(q, 4000); if (u.pathname === '/api/ja') return schick(a, 200, {ja:await tuer.bestaetigen(wer, w.passwort, q)});
      if (u.pathname === '/api/geraete-weg') tuer.alleWeg(); else tuer.weg(String(w.id)); if (u.pathname === '/api/geraete-weg' || w.id === wer.id) a.setHeader('Set-Cookie', tuer.raus()); return schick(a, 200, {geraete:tuer.liste(wer)});
    }
    const t = u.pathname.replace(/^\/api\//, ''); if (q.method !== 'POST' || !Object.hasOwn(TUN, t)) return schick(a, 404, {fehler:'Gibt es nicht.'}); if (umzug.ruhe.an) return schick(a, 400, {fehler:'Gerade wird alles für den Umzug eingepackt.'});
    const w = await koerper(q, t === 'app-einfuegen' ? 3e7 : 2e6), r = await einmal(P + t + (wer.id || ''), q.headers['x-einmal'], () => { if (HEIKEL.has(t) && !tuer.jawort(wer, q.headers['x-ja'])) throw Object.assign(new Hinweis('Dafür braucht es dein Passwort.'), {stand:428}); return beschaeftigt(() => TUN[t](w)); }); if (LESEN.has(t)) return schick(a, 200, r); if (P === 'valv' && w.id){ const d = L.dbs.find(x => x.id === w.id && !x.geloescht); if (d) valv.frisch(d); } return schick(a, 200, {...r, stand:await stand(P)});
  } catch (e){ if (!(e instanceof Hinweis)) console.error(q.method, u.pathname, e); if (a.headersSent) return a.destroy(); schick(a, e instanceof Hinweis ? e.stand || 400 : 500, {fehler:e instanceof Hinweis ? e.message : 'Da ging etwas schief. Versuch es nochmal.'}); }
});
zert.bereit(); server.requestTimeout = 0; server.listen(8080, '0.0.0.0');
process.on('unhandledRejection', e => console.error('Unerwartet', e));
await warte(async () => { await tor(); return true; }, 60000, 'Das Tor antwortet nicht').catch(e => console.error(e.message));
(async function los(){ try { await heimnetz.nachziehen(true); await valv.einrichten(); await tor(); await smedja.wecken(); await tor(); } catch (e){ console.error('Einrichten', e.message); valv.bereitschaft.text = 'Valv kommt gerade nicht hoch. Es wird weiter versucht.'; setTimeout(los, 15000); } })();
const immer = (tun, ms) => { let an = false; const l = async () => { if (an || umzug.ruhe.an) return; an = true; try { await tun(); } catch (e){ console.error(e.message); } an = false; }; setInterval(l, ms); setTimeout(l, 3000); };
immer(smedja.messen, 10000); immer(async () => { if (await torWach()) return; if (SERVER) await still(['start', 'gnista-tor']); await tor(); await smedja.anhaengen(); }, 3000); immer(() => beschaeftigt(valv.nacht), 60000); immer(valv.wachen, 60000); immer(heimnetz.nachziehen, 60000); immer(() => beschaeftigt(valv.aufsNas), 60000); immer(smedja.aufraeumen, 600000); immer(fotos, 30000);
