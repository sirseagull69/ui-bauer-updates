/* Das Tor (Caddy): welche Adresse führt wohin. Es wird nur über eine Datei-Leitung gesteuert, an die keine App herankommt. */
import http from 'node:http';
import fs from 'node:fs';
import {L, PORT, SERVER, SERVER_ADRESSE, ENDUNG, voll, vorn, netzadresse, app, db, zaehlen, ORT, FRUEHER, FREMD} from './lager.js';
import {HTTPS, vorraum} from './zert.js';
import {protokolliere} from './mitschrift.js';
const zu = d => ({handler:'reverse_proxy', upstreams:[{dial:d}]});
const text = (s, t) => ({handler:'static_response', status_code:s, headers:{'Content-Type':['text/html; charset=utf-8']}, body:'<!doctype html><meta charset="utf-8"><title>' + t + '</title><p style="font:20px system-ui;margin:15vh 10vw">' + t + '</p>'});
const eigene = h => ({match:[{host:h}], handle:h && [zu('leitung:8080')], terminal:true});
/* Fremde Programme: Host-Name und WebSocket gehen unverändert durch, die Adresse des Geräts steht in X-Forwarded-For. Stellt Ole das Tor um, bleiben offene Verbindungen bestehen */
const FREMDE = SERVER ? Object.keys(FREMD).map(voll) : [];
const fremd = () => FREMDE.map((h, i) => ({match:[{host:[h]}], terminal:true, handle:[{...zu(Object.values(FREMD)[i]), stream_close_delay:'8h'}]}));
function datenbank(d){
  const w = (pfad, ziel) => ({match:[{path:[pfad + '/*']}], handle:[{handler:'rewrite', strip_path_prefix:pfad}, {...zu(ziel), headers:{request:{set:{'X-Forwarded-Prefix':[pfad]}}, response:{delete:['Access-Control-Allow-Origin','Access-Control-Allow-Headers','Access-Control-Allow-Methods','Access-Control-Allow-Credentials','Access-Control-Expose-Headers','Access-Control-Max-Age']}}}], terminal:true});
  const h = 'valv-' + d.kern;
  return {match:[{host:[voll(d.id + '.daten')]}], terminal:true, handle:[{handler:'subroute', routes:[
    {handle:[{handler:'headers', response:{set:{'Access-Control-Allow-Origin':['*'], 'Access-Control-Expose-Headers':['*'], 'Access-Control-Allow-Methods':['GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS'], 'Access-Control-Allow-Headers':['{http.request.header.Access-Control-Request-Headers}'], 'Access-Control-Max-Age':['3600']}, deferred:true}}]},
    {match:[{method:['OPTIONS'], header:{'Access-Control-Request-Method':['*']}}], handle:[{handler:'static_response', status_code:204}], terminal:true},
    {match:[{header:{Apikey:['*']}, not:[{header:{Authorization:['*']}}]}], handle:[{handler:'headers', request:{set:{Authorization:['Bearer {http.request.header.Apikey}']}}}]},
    /* Ist der Platz voll, kommt nichts Neues mehr hinein. Löschen, Lesen und Anmelden gehen weiter */
    ...(d.voll ? [{match:[{method:['POST', 'PUT', 'PATCH'], path:['/rest/v1/*'], not:[{path:['/rest/v1/rpc/*']}]}, {method:['POST', 'PUT', 'PATCH'], path:['/storage/v1/object/*', '/storage/v1/upload/*', '/storage/v1/s3/*'], not:[{path:['/storage/v1/object/list/*', '/storage/v1/object/list-v2/*', '/storage/v1/object/sign/*']}]}], handle:[{handler:'static_response', status_code:507, headers:{'Content-Type':['application/json; charset=utf-8']}, body:JSON.stringify({code:'507', error:'Voll', message:'Der Platz dieser Datenbank ist voll.'})}], terminal:true}] : []),
    w('/auth/v1', h + '-auth:9999'), w('/rest/v1', h + '-rest:3000'), w('/storage/v1', h + '-dateien:5000'),
    {handle:[text(404, 'Hier wohnt eine Datenbank. Ansehen kannst du sie in Valv.')]}]}]};
}
/* Ohne diese Ansage zeigt der Browser nach einer neuen Fassung noch Stunden lang alte Dateien. Sagt die App selbst etwas dazu, gilt das */
const frisch = {handler:'headers', response:{require:{headers:{'Cache-Control':null}}, set:{'Cache-Control':['no-cache']}, deferred:true}};
export function bau(){
  const r = [eigene([ORT.smedja, ORT.valv, ...FRUEHER].map(voll)), ...fremd()];
  for (const d of L.dbs) if (!d.geloescht) r.push(datenbank(d));
  for (const a of L.apps) if (!a.geloescht){
    const f = L.fassungen.find(x => x.p === a.kern && x.stand === 'online');
    const h = [voll(a.id), ...L.adressen.filter(x => x.p === a.kern).map(x => x.name)];
    r.push({match:[{host:h}], terminal:true, handle:[frisch, a.aus ? text(503, 'Diese App ist gerade angehalten.') : f ? zu(f.behaelter + ':' + f.port) : text(503, 'Hier ist noch nichts online.')]});
  }
  r.push({match:[{host:SERVER ? ['localhost', ENDUNG, SERVER_ADRESSE].filter(Boolean) : ['localhost']}], handle:[{handler:'static_response', status_code:302, headers:{Location:[netzadresse(ORT.smedja) + '/']}}], terminal:true}, {handle:[text(404, 'Diese Adresse gibt es hier nicht.')]});
  /* Was fremde Programme tun, schreibt Ole nicht mit. Sind sie aus, steht dort ein Satz statt einer leeren Seite */
  const logs = FREMDE.length ? {skip_hosts:FREMDE} : {}, errors = FREMDE.length ? {errors:{routes:[{match:[{host:FREMDE}], handle:[text('{http.error.status_code}', 'Dieses Programm ist gerade nicht an.')], terminal:true}]}} : {};
  const innen = {protocols:['h1', 'h2'], automatic_https:{disable_redirects:true}, logs, ...errors, routes:r};
  /* Derselbe Eingang noch einmal für leitung/handy.js, als Datei-Leitung. Dort steht vorneweg, von welchem Gerät die Verbindung kommt */
  const handy = {listen:['unix//handy/tor.sock'], listener_wrappers:[{wrapper:'proxy_protocol', timeout:'5s'}, {wrapper:'tls'}], tls_connection_policies:[{}], ...innen};
  const alle = HTTPS ? {alle:{listen:[':443'], ...innen}, handy, vorraum:{listen:[':' + PORT], automatic_https:{disable:true}, routes:[...vorraum(netzadresse(ORT.smedja) + '/'), {handle:[text(404, 'Diese Adresse gibt es hier nicht.')]}]}} : {alle:{listen:[':' + PORT], automatic_https:{disable:true}, logs, ...errors, routes:r}};
  return {admin:{listen:'unix//tor/admin.sock'}, ...(HTTPS ? {storage:{module:'file_system', root:'/zert/caddy'}} : {}),
    logging:{logs:{default:{exclude:['http.log.access']}, zugriff:{writer:{output:'file', filename:'/tor/zugriff.log', roll_size_mb:20, roll_keep:1}, encoder:{format:'json'}, include:['http.log.access']}}},
    apps:{http:{servers:alle}, ...(HTTPS ? {pki:{certificate_authorities:{local:{name:'Heimserver', install_trust:false, root:{certificate:'/zert/ca/wurzel.crt', private_key:'/zert/ca/wurzel.key', format:'pem_file'}}}}, tls:{automation:{policies:[{issuers:[{module:'internal', ca:'local'}]}]}}} : {})}};
}
const stelleTor = () => new Promise((gut, schlecht) => {
  const b = JSON.stringify(bau()), q = http.request({agent:false, socketPath:'/tor/admin.sock', path:'/load', method:'POST', headers:{'Content-Type':'application/json', 'Content-Length':Buffer.byteLength(b), Host:'localhost'}}, r => { let t = ''; r.on('data', d => t += d); r.on('end', () => r.statusCode < 300 ? gut() : schlecht(new Error('Tor: ' + t))); });
  q.setTimeout(10000, () => q.destroy(new Error('Tor antwortet nicht'))); q.on('error', schlecht); q.end(b);
});
/* Beim Umstellen startet das Tor seinen Eingang kurz neu. Kommt gerade dann der nächste Wunsch, reißt die Leitung ab. Darum immer einer nach dem anderen, und bei einem Abriss noch zweimal */
let dran = Promise.resolve();
export const tor = () => { const meins = dran.then(async () => { for (let n = 0; ; n++) try { return await stelleTor(); } catch (e){ if (!e.code || n > 1) throw e; await new Promise(w => setTimeout(w, 300)); } }); dran = meins.catch(() => {}); return meins; };
/* Weiß das Tor noch, was es tun soll? Nach einem Neustart hat es alles vergessen */
export const torWach = () => new Promise(gut => { const q = http.get({agent:false, socketPath:'/tor/admin.sock', path:'/config/apps', headers:{Host:'localhost'}}, r => { let t = ''; r.on('data', d => t += d); r.on('end', () => gut(t.trim().length > 6)); }); q.setTimeout(3000, () => q.destroy(new Error('still'))); q.on('error', () => gut(false)); });
/* Zugriffe mitlesen: daraus werden Aufrufe und Verlauf */
let stelle = null, nummer = 0, rest = '';
function lies(){
  let s; try { s = fs.statSync('/tor/zugriff.log'); } catch { return; }
  if (stelle === null || s.ino !== nummer || s.size < stelle){ stelle = nummer ? 0 : s.size; nummer = s.ino; rest = ''; }
  if (s.size === stelle) return;
  const n = Math.min(s.size - stelle, 4e6), b = Buffer.alloc(n), h = fs.openSync('/tor/zugriff.log', 'r'); fs.readSync(h, b, 0, n, stelle); fs.closeSync(h); stelle += n;
  const z = (rest + b.toString('utf8')).split('\n'); rest = z.pop();
  for (const x of z){ try { eintrag(JSON.parse(x)); } catch {} }
}
function eintrag(e){
  const w = e.request.host.replace(/:\d+$/, ''), v = vorn(w), m = /^(.+)\.daten$/.exec(v || ''); if (m){ const d = db(m[1]); if (d && e.request.method !== 'OPTIONS') zaehlen(d); return; }
  const a = app(v || w) || L.apps.find(x => !x.geloescht && L.adressen.some(y => y.name === w && y.p === x.kern)); if (!a) return;
  const pfad = e.request.uri.split('?')[0], seite = /text\/html/.test((e.request.headers.Accept || []).join()) && e.request.method === 'GET';
  if (seite && e.status < 400) zaehlen(a);
  if (seite || e.status >= 400) protokolliere(a.kern, e.status >= 500 ? 'fehler' : e.status >= 400 ? 'warnung' : '', e.status >= 500 ? '„' + pfad + '“ ging nicht, Antwort ' + e.status : e.status === 404 ? '„' + pfad + '“ gibt es nicht' : e.status >= 400 ? '„' + pfad + '“ abgelehnt, Antwort ' + e.status : '„' + pfad + '“ ausgeliefert, ' + Math.max(1, Math.round(e.duration*1000)) + ' ms', e.ts*1000);
}
setInterval(lies, 1000);
