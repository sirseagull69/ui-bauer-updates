/* Valv: Jede Datenbank ist ein eigener kleiner Server aus vier Teilen von Supabase: Postgres, Logins, Schnittstelle und Dateien. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {spawn} from 'node:child_process';
import pg from 'pg';
import {NAME, gezaehltSeit, wach, L, merk, sofort, zufall, Hinweis, kurz, VERGEBEN, passierte, SERVER, netzadresse, db, stunde} from './lager.js';
import {docker, still, sorge, warte} from './docker.js';
import {tor} from './tor.js';
import {POSTGRES, DB, DB_HOECHSTENS, DB_STUFEN, DB_REST, DB_PLATTE, DB_FREI, KERNE, inWorten, maschine} from './grenzen.js';
import {messwerte} from './messen.js';
import * as nas from './nas.js';
const BILD = {db:'supabase/postgres:17.6.1.136', auth:'supabase/gotrue:v2.200.0', rest:'postgrest/postgrest:v14.18', dateien:'supabase/storage-api:v1.112.8'};
export const bereitschaft = {da:false, text:'Valv wird zum ersten Mal eingerichtet. Das dauert ein paar Minuten.'};
/* Was Valv gerade macht, in einem Satz. Die Oberfläche fragt danach, wenn etwas länger dauert */
export const tut = {text:''};
const TEIL = {db:'die Datenbank', rest:'die Tabellen', auth:'die Logins', dateien:'den Platz für Dateien'};
/* Lädt fehlende Bausteine vorab, damit das erste Anlegen nicht minutenlang wartet */
async function holen(sag, muss){ const l = Object.keys(BILD); for (const [i, k] of l.entries()){ if (await still(['image', 'inspect', BILD[k], '-f', '{{.Id}}']) !== null) continue; sag('Valv lädt einmalig ' + TEIL[k] + ' aus dem Netz, Baustein ' + (i + 1) + ' von ' + l.length + '. Das dauert ein paar Minuten.'); try { await docker(['pull', '-q', BILD[k]], {ms:1200000}); } catch (e){ console.error('Laden', BILD[k], e.message); if (muss) throw new Hinweis('Valv konnte ' + TEIL[k] + ' nicht laden. Ist ' + (SERVER ? 'der Server' : 'der PC') + ' online? Dann versuch es nochmal.'); } } }
const pgname = d => d.pg; export const ident = n => '"' + String(n).replace(/"/g, '""') + '"'; const lit = t => "'" + String(t).replace(/'/g, "''") + "'";
/* Datenbanken von früher liegen noch gemeinsam in gnista-db, bis sie umgezogen sind. Neue haben von Anfang an ihren eigenen Server */
const name = (d, w) => 'valv-' + d.kern + '-' + w, admin = d => d.eigen ? d.admin : L.admin, bandDaten = d => 'gnista-pg-' + d.kern, bandSchluessel = d => 'gnista-pgs-' + d.kern;
export const dbHost = d => d.eigen ? name(d, 'db') : 'gnista-db';
const ADMIN = d => ({host:dbHost(d), user:'supabase_admin', password:admin(d)});
async function als(cfg, tun){ const c = new pg.Client({connectionTimeoutMillis:8000, ...cfg}); c.on('error', () => {}); await c.connect(); try { return await tun(c); } finally { await c.end().catch(() => {}); } }
export const chef = (d, wo, tun) => als({...ADMIN(d), database:wo}, tun);
/* Alles, was man in Tabellen tut, läuft als Besitzer genau dieser einen Datenbank. Er kommt an keine andere heran. */
const besitzer = (d, tun) => als({host:dbHost(d), user:pgname(d), password:d.pw, database:pgname(d), statement_timeout:20000}, tun);
/* Zum Aufräumen darf man auch schreiben, wenn der Platz voll ist */
const aufraeumer = (d, tun) => besitzer(d, async c => { await c.query('set default_transaction_read_only to off'); return tun(c); });

/* Schlüssel: dieselbe Art Ausweis, die Supabase benutzt */
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
export function ausweis(d, rolle){ const k = b64({alg:'HS256', typ:'JWT'}) + '.' + b64({role:rolle, iss:'supabase', iat:Math.floor(d.jwtSeit/1000), exp:Math.floor(d.jwtSeit/1000) + 10*365*86400}); return k + '.' + crypto.createHmac('sha256', d.jwt).update(k).digest('base64url'); }
export const adresse = d => netzadresse(d.id + '.daten');
export const umgebung = d => { const u = adresse(d), a = ausweis(d, 'anon'); return [['DATABASE_URL', 'postgres://' + pgname(d) + ':' + d.pw + '@gnista-db:5432/' + pgname(d)], ['SUPABASE_URL', u], ['SUPABASE_ANON_KEY', a], ['SUPABASE_SERVICE_ROLE_KEY', ausweis(d, 'service_role')], ['NEXT_PUBLIC_SUPABASE_URL', u], ['NEXT_PUBLIC_SUPABASE_ANON_KEY', a], ['VITE_SUPABASE_URL', u], ['VITE_SUPABASE_ANON_KEY', a]]; };

export async function einrichten(){
  bereitschaft.text = 'Valv holt die Datenbank. Beim ersten Mal dauert das ein paar Minuten.';
  await holen(t => { bereitschaft.text = t; });
  if (L.dbs.some(d => !d.eigen)) await gemeinsam();
  bereitschaft.text = 'Die Dienste starten.';
  for (const d of L.dbs) if (!d.geloescht) await (d.eigen ? server(d).then(() => haken.vorDiensten?.(d)).then(() => dienste(d)) : Date.now() - (d.umzug || 0) < 72e6 ? dienste(d) : umziehen(d)).catch(e => console.error('Dienste', d.id, e.message));
  /* Wohnt niemand mehr im gemeinsamen Server, geht er aus. Seine Daten bleiben als Rückweg liegen */
  if (L.dbs.every(d => d.eigen) && await still(['inspect', 'gnista-db', '-f', '{{.State.Running}}']) === 'true'){
    for (const n of (await still(['inspect', 'gnista-db', '-f', '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}']) || '').split(' ').filter(n => n && n !== 'gnista-innen')) await still(['network', 'disconnect', '-f', n, 'gnista-db']);
    await als({host:'gnista-db', user:'supabase_admin', password:L.admin, database:'postgres'}, async c => { for (const d of L.dbs) if (d.umgezogen && (await c.query('select 1 from pg_roles where rolname=$1', [d.pg])).rowCount) await c.query('alter role ' + ident(d.pg) + ' login'); }).catch(e => console.error(e.message));
    await still(['stop', '-t', '60', 'gnista-db']);
  }
  bereitschaft.da = true;
}
const POSTGRES_AN = ['postgres', '-c', 'config_file=/etc/postgresql/postgresql.conf', '-c', 'log_min_messages=fatal'];
/* Der frühere gemeinsame Server. Läuft nur noch, solange eine Datenbank darin wohnt */
async function gemeinsam(){
  await sorge('gnista-db', ['--network', 'gnista-innen', '-v', 'gnista-postgres:/var/lib/postgresql/data', '-v', 'gnista-postgres-schluessel:/etc/postgresql-custom', '-e', 'POSTGRES_PASSWORD=' + L.admin, '-e', 'JWT_EXP=3600', '--shm-size', '256m'], BILD.db, POSTGRES_AN, POSTGRES);
  await warte(() => docker(['exec', 'gnista-db', 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], {ms:5000}), 240000, 'Die Datenbank startet nicht');
}
/* Der eigene Server einer Datenbank: eigener Speicherort, eigenes Passwort, eigener Arbeitsspeicher */
const groesseVon = d => Math.min(d.mb || DB, DB_HOECHSTENS);
async function server(d){
  await sorge(name(d, 'db'), ['--network', 'gnista-innen', '--stop-timeout', '60', '--pids-limit', '512', '-v', bandDaten(d) + ':/var/lib/postgresql/data', '-v', bandSchluessel(d) + ':/etc/postgresql-custom', '-e', 'POSTGRES_PASSWORD=' + admin(d), '-e', 'JWT_EXP=3600', '--shm-size', '256m'], BILD.db, [...POSTGRES_AN, '-c', 'shared_buffers=64MB', '-c', 'max_connections=60', '-c', 'max_wal_size=256MB', '-c', 'min_wal_size=64MB', '-c', 'maintenance_work_mem=48MB'], groesseVon(d) - DB_REST, KERNE);
  await warte(() => docker(['exec', name(d, 'db'), 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], {ms:5000}), 240000, 'Der Server von ' + d.name + ' startet nicht');
}
/* Auf einem frischen Server: Passwörter der Dienste setzen, Besitzer anlegen, leere Datenbank dazu */
const einziehen = (d, vorlage) => warte(() => chef(d, 'postgres', async c => {
  for (const r of ['authenticator', 'supabase_auth_admin', 'supabase_storage_admin', 'postgres', 'pgbouncer']) await c.query('alter role ' + r + ' password ' + lit(admin(d)));
  if (!(await c.query('select 1 from pg_roles where rolname=$1', [d.pg])).rowCount){ await c.query('create role ' + ident(d.pg) + ' login password ' + lit(d.pw)); await c.query('grant ' + ident(d.pg) + ' to supabase_admin'); }
  await c.query('revoke connect on database postgres from public');
  if (!(await c.query('select 1 from pg_database where datname=$1', [d.pg])).rowCount){ if (vorlage === 'postgres') await c.query("select pg_terminate_backend(pid) from pg_stat_activity where datname='postgres' and pid<>pg_backend_pid()"); await c.query('create database ' + ident(d.pg) + ' template ' + vorlage); }
  return true; }), 120000, 'Der Server von ' + d.name + ' ließ sich nicht einrichten');
const serverWeg = async d => { await still(['rm', '-f', name(d, 'db')]); for (const b of [bandDaten(d), bandSchluessel(d)]) await still(['volume', 'rm', '-f', b]); };

/* Was genau drin ist: jede Tabelle mit ihrer Zeilenzahl und einer Prüfsumme über den Inhalt, dazu die Zählerstände. So sieht man nach dem Umzug, ob wirklich alles da ist */
export const inhalt = (d, pgn) => chef(d, pgn, async c => {
  const o = {}, {rows} = await c.query("select n.nspname as s, c.relname as t, c.relkind as k from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','S') and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg\\_%' order by 1,2");
  await c.query("set timezone to 'UTC'"); await c.query("set extra_float_digits to 3");
  for (const x of rows){ const T = ident(x.s) + '.' + ident(x.t); o[x.s + '.' + x.t] = x.k === 'S' ? JSON.stringify((await c.query('select last_value, is_called from ' + T)).rows[0]) : JSON.stringify((await c.query('select count(*)::int as n, coalesce(sum(hashtextextended(t::text, 0)::numeric), 0)::text as p from ' + T + ' t')).rows[0]); }
  return o; });
/* Umzug aus dem gemeinsamen in den eigenen Server. Solange steht die Datenbank still, damit nichts dazwischenkommt. Umgeschaltet wird erst, wenn alles verglichen ist. Der alte Stand bleibt liegen */
async function umziehen(d){
  await dienstWeg(d); const neu = {...d, eigen:true, admin:zufall(24)};
  try {
    bereitschaft.text = '„' + d.name + '“ bekommt einen eigenen kleinen Server. Vorher wird gesichert.'; const w = await sichern1(d, true); bereitschaft.text = '„' + d.name + '“ zieht um.';
    /* Der Besitzer darf kurz nicht herein, so kann auch eine App mit direkter Verbindung in dieser Zeit nichts schreiben */
    await chef(d, 'postgres', async c => { await c.query('alter role ' + ident(d.pg) + ' nologin'); await c.query('select pg_terminate_backend(pid) from pg_stat_activity where datname=$1', [d.pg]); });
    const vorher = await inhalt(d, d.pg); await serverWeg(neu);
    await docker(['run', '--rm', '--network', 'none', '--entrypoint', 'cp', '-v', 'gnista-postgres-schluessel:/alt:ro', '-v', bandSchluessel(neu) + ':/neu', BILD.db, '-a', '/alt/.', '/neu/']);
    await server(neu); await einziehen(neu, 'template0'); const halt = '/daten/umzug-' + d.kern + '.dump';
    try { await docker(['exec', '-e', 'PGPASSWORD', 'gnista-db', 'pg_dump', '-h', '127.0.0.1', '-U', 'supabase_admin', '-Fc', '-d', d.pg], {aus:fs.createWriteStream(halt, {mode:0o600}), ms:3600000, geheim:{PGPASSWORD:L.admin}}); await docker(['exec', '-i', '-e', 'PGPASSWORD', name(neu, 'db'), 'pg_restore', '-h', '127.0.0.1', '-U', 'supabase_admin', '--exit-on-error', '-d', d.pg], {ein:fs.createReadStream(halt), ms:3600000, geheim:{PGPASSWORD:neu.admin}}); } finally { fs.rmSync(halt, {force:true}); }
    await dbRechte(neu, d.pg); const nachher = await inhalt(neu, d.pg), anders = [...new Set([...Object.keys(vorher), ...Object.keys(nachher)])].filter(k => vorher[k] !== nachher[k]);
    if (anders.length) throw new Error('Nach dem Umzug nicht gleich: ' + anders.join(', '));
    await dienste(neu); await bereit(neu); d.eigen = true; d.admin = neu.admin; d.umgezogen = Date.now(); delete d.umzug; sofort(); passierte(d.id, d.name, 'Hat jetzt einen eigenen Server'); console.log('Umgezogen', d.id, Object.keys(vorher).length + ' Tabellen und Zähler gleich, Sicherung', w);
  } catch (e){
    /* Zurück auf den alten Platz, der ist unverändert */
    console.error('Umzug', d.id, e.message); await dienstWeg(d); await serverWeg(neu); await chef(d, 'postgres', c => c.query('alter role ' + ident(d.pg) + ' login')).catch(x => console.error(x.message)); d.umzug = Date.now(); sofort(); passierte(d.id, d.name, 'Umzug ging nicht, läuft wie bisher'); await dienste(d);
  }
}
async function dienste(d){
  const pgurl = r => 'postgres://' + r + ':' + admin(d) + '@' + dbHost(d) + ':5432/' + pgname(d), e = o => Object.entries(o).flatMap(([k, v]) => ['-e', k + '=' + v]), u = adresse(d), netz = ['--network', 'gnista-innen', '--security-opt', 'no-new-privileges'];
  fs.mkdirSync('/dateien/' + d.kern, {recursive:true});
  await Promise.all([
    sorge(name(d, 'auth'), [...netz, ...e({GOTRUE_API_HOST:'0.0.0.0', GOTRUE_API_PORT:9999, API_EXTERNAL_URL:u + '/auth/v1', GOTRUE_DB_DRIVER:'postgres', GOTRUE_DB_DATABASE_URL:pgurl('supabase_auth_admin'), GOTRUE_DB_MAX_POOL_SIZE:5, GOTRUE_DB_MAX_IDLE_POOL_SIZE:2, GOTRUE_SITE_URL:netzadresse(d.id), GOTRUE_DISABLE_SIGNUP:d.offen === false, GOTRUE_JWT_ADMIN_ROLES:'service_role', GOTRUE_JWT_AUD:'authenticated', GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated', GOTRUE_JWT_EXP:3600, GOTRUE_JWT_SECRET:d.jwt, GOTRUE_JWT_ISSUER:u + '/auth/v1', GOTRUE_EXTERNAL_EMAIL_ENABLED:d.wege[1], GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED:false, GOTRUE_MAILER_AUTOCONFIRM:true, GOTRUE_PASSWORD_MIN_LENGTH:10})], BILD.auth, [], d.eigen ? 96 : 256),
    sorge(name(d, 'rest'), [...netz, ...e({PGRST_DB_URI:pgurl('authenticator'), PGRST_DB_SCHEMAS:'public,graphql_public', PGRST_DB_MAX_ROWS:1000, PGRST_DB_EXTRA_SEARCH_PATH:'public,extensions', PGRST_DB_ANON_ROLE:'anon', PGRST_DB_POOL:4, PGRST_JWT_SECRET:d.jwt})], BILD.rest, [], d.eigen ? 128 : 256),
    sorge(name(d, 'dateien'), [...netz, '--mount', 'type=volume,src=gnista-dateien,dst=/var/lib/storage,volume-subpath=' + d.kern, ...e({ANON_KEY:ausweis(d, 'anon'), SERVICE_KEY:ausweis(d, 'service_role'), AUTH_JWT_SECRET:d.jwt, DATABASE_URL:pgurl('supabase_storage_admin'), DATABASE_MAX_CONNECTIONS:5, STORAGE_PUBLIC_URL:u, REQUEST_ALLOW_X_FORWARDED_PATH:true, FILE_SIZE_LIMIT:524288000, STORAGE_BACKEND:'file', GLOBAL_S3_BUCKET:'valv', FILE_STORAGE_BACKEND_PATH:'/var/lib/storage', TENANT_ID:'valv', REGION:'lokal', ENABLE_IMAGE_TRANSFORMATION:false, NODE_OPTIONS:'--max-old-space-size=' + (d.eigen ? 160 : 256)})], BILD.dateien, [], d.eigen ? 288 : 512)]);
}
/* Vor dem Umzug auf ein anderes Gerät: Die Dienste gehen aus, der Server der Datenbank bleibt noch an */
export const dienstAus = d => still(['stop', '-t', '20', ...['auth', 'rest', 'dateien'].map(w => name(d, w))]);
/* Jede Datei mit Prüfsumme und den Angaben, die der Dienst an sie heftet, etwa ob es ein Bild ist */
export async function dateiSummen(d){
  const wurzel = '/dateien/' + d.kern, o = {}, l = []; if (!fs.existsSync(wurzel)) return o; const geh = p => { for (const x of fs.readdirSync(p, {withFileTypes:true})){ const q = path.join(p, x.name); if (x.isDirectory()) geh(q); else if (x.isFile()) l.push(q); } }; geh(wurzel);
  for (const f of l){ const h = crypto.createHash('sha256'); await pipeline(fs.createReadStream(f), h); o[path.relative(wurzel, f)] = h.digest('hex'); }
  const heft = await new Promise((g, s) => { const k = spawn('getfattr', ['-R', '-P', '-d', '-e', 'base64', '-m', '^user\\.', '--absolute-names', wurzel], {stdio:['ignore', 'pipe', 'ignore']}); let t = ''; k.stdout.on('data', x => t += x); k.on('error', s); k.on('close', () => g(t)); });
  for (const b of heft.split('\n\n')){ const [k, ...z] = b.split('\n').filter(Boolean); const n = k?.startsWith('# file: ') && path.relative(wurzel, k.slice(8)); if (n && o[n]) o[n] += ' ' + crypto.createHash('sha256').update(z.sort().join('\n')).digest('hex').slice(0, 16); }
  return o;
}
/* Wird von umzug.js gesetzt und läuft je Datenbank einmal, wenn ihr Server steht und bevor die Dienste starten */
export const haken = {vorDiensten:null};
/* Auf einem frischen Server gibt es nur den Eintrag und die Sicherung. Der neueste Stand kommt wieder hinein, mit denselben Schlüsseln wie vorher */
export async function ausSicherung(d){
  const o = path.join(ORT, d.kern), l = (fs.existsSync(o) ? fs.readdirSync(o) : []).filter(x => STEMPEL.test(x) && fs.existsSync(path.join(o, x, 'info.json'))).map(x => ({wann:JSON.parse(fs.readFileSync(path.join(o, x, 'info.json'), 'utf8')).wann, ort:d.kern + '/' + x})).sort((a, b) => b.wann - a.wann);
  fs.mkdirSync('/dateien/' + d.kern, {recursive:true}); await einziehen(d, 'postgres'); await dbRechte(d, d.pg); d.sicher = l; if (l.length) await zurueck1(d, l[0].wann, true); await dienstAus(d); return l[0]?.wann || 0;
}
const dienstWeg = d => Promise.all(['auth', 'rest', 'dateien'].map(w => still(['rm', '-f', name(d, w)])));
const bereit = d => warte(async () => (await Promise.all([fetch('http://' + name(d, 'auth') + ':9999/health'), fetch('http://' + name(d, 'rest') + ':3000/'), fetch('http://' + name(d, 'dateien') + ':5000/status')])).every(r => r.ok), 180000, 'Die Dienste antworten nicht');

const RECHTE = d => { const o = ident(pgname(d)); return ['alter schema public owner to ' + o, 'alter default privileges for role ' + o + ' in schema public grant all on tables to service_role', 'alter default privileges for role ' + o + ' in schema public grant all on sequences to service_role', 'grant usage on schema auth, extensions, storage to ' + o, 'grant select, references on all tables in schema auth to ' + o, 'alter default privileges for role supabase_auth_admin in schema auth grant select, references on tables to ' + o]; };
async function dbRechte(d, pgn){ await chef(d, 'postgres', async c => { await c.query('revoke connect on database ' + ident(pgn) + ' from public'); await c.query('grant connect, create, temporary on database ' + ident(pgn) + ' to ' + ident(pgname(d))); await c.query('grant connect on database ' + ident(pgn) + ' to authenticator, supabase_auth_admin, supabase_storage_admin'); await c.query('alter database ' + ident(pgn) + ' set "app.settings.jwt_exp" to \'3600\''); }); await chef(d, pgn, async c => { for (const q of RECHTE(d)) await c.query(q); }); }
function da(){ if (!bereitschaft.da) throw new Hinweis('Valv richtet sich gerade noch ein. Versuch es gleich nochmal.'); }
export const finde = id => { const d = db(id); if (!d) throw new Hinweis('Diese Datenbank gibt es nicht mehr.'); return d; };

let schlange = Promise.resolve();
export const anlegen = (n, verbunden, kern) => { const x = schlange.then(() => anlegen1(n, verbunden, kern)); schlange = x.catch(() => {}); return x; };
async function anlegen1(n, verbunden, altKern){
  da(); n = String(n || '').trim().slice(0, 60); const id = kurz(n); if (!id) throw new Hinweis('Ein Name fehlt noch.'); if (db(id) || VERGEBEN.includes(id)) throw new Hinweis('Den Namen gibt es schon. Nimm einen anderen.');
  const kern = altKern || id + '-' + crypto.randomBytes(3).toString('hex'), d = {id, kern, pg:'v_' + kern.replace(/-/g, '_'), name:n, form:L.dbs.length % 5, wann:Date.now(), eigen:true, admin:zufall(24), jwt:zufall(32), jwtSeit:Date.now(), pw:zufall(24), verbunden:!!verbunden, wege:[false, true, false], offen:false, ordner:{}, sicher:[], stunden:{}};
  const frei = maschine().frei/1048576; if (frei && frei < DB_FREI) throw new Hinweis('Gerade sind nur ' + inWorten(Math.round(frei)) + ' Arbeitsspeicher frei. Eine neue Datenbank braucht etwa ' + inWorten(DB_FREI) + '. Halte eine App an oder lösch etwas, das du nicht mehr brauchst.');
  try {
    await holen(t => { tut.text = t; }, true); tut.text = 'Der eigene kleine Server startet.';
    await server(d); tut.text = 'Die Tabellen werden angelegt.'; await einziehen(d, 'postgres');
    await dbRechte(d, d.pg); tut.text = 'Logins und Platz für Dateien starten.'; await dienste(d); tut.text = 'Valv wartet, bis alles antwortet.'; await bereit(d);
    await chef(d, d.pg, c => c.query('grant select, references on all tables in schema auth to ' + ident(d.pg)));
    await besitzer(d, async c => { await c.query('create table eintraege (id bigint generated always as identity primary key, name text not null, fertig boolean not null default false)'); await c.query('alter table eintraege enable row level security'); });
    L.dbs.push(d); await tor(); passierte(id, n, 'Neu angelegt'); sofort(); return d;
  } catch (e){ L.dbs = L.dbs.filter(x => x !== d); await endgueltig(d).catch(() => {}); throw e instanceof Hinweis ? e : (console.error('Anlegen', e), new Hinweis('„' + n + '“ ließ sich nicht anlegen. Alles Halbfertige ist wieder weg, du kannst es nochmal versuchen.')); } finally { tut.text = ''; }
}
async function endgueltig(d){
  await dienstWeg(d); if (d.eigen) await serverWeg(d); else await chef(d, 'postgres', async c => { await c.query('drop database if exists ' + ident(d.pg) + ' with (force)'); await c.query('drop role if exists ' + ident(d.pg)); }); fs.rmSync('/dateien/' + d.kern, {recursive:true, force:true});
  /* Nachsehen statt hoffen: Liegt noch etwas da, bleibt der Eintrag stehen, sonst wüsste niemand mehr davon */
  const reste = [...(await docker(['ps', '-a', '--format', '{{.Names}}'])).split('\n').filter(x => ['db', 'auth', 'rest', 'dateien'].some(w => x === name(d, w))), ...(await docker(['volume', 'ls', '-q'])).split('\n').filter(x => x === bandDaten(d) || x === bandSchluessel(d))];
  if (reste.length) throw new Hinweis('„' + d.name + '“ ließ sich nicht ganz wegräumen. Valv versucht es jede Nacht wieder.');
}
/* Löschen ist erst mal nur Wegräumen. Eine Woche lang lässt es sich zurückholen, davor wird gesichert. */
export async function loeschen(d){ da(); await sichern(d); d.geloescht = Date.now(); sofort(); await tor(); await dienstWeg(d); if (d.eigen) await still(['stop', '-t', '60', name(d, 'db')]); passierte('', d.name, 'Datenbank gelöscht'); }
const WOCHE = 7*864e5;
export const weggeraeumt = () => L.dbs.filter(d => d.geloescht).map(d => ({kern:d.kern, id:d.id, name:d.name, bis:d.geloescht + WOCHE, kopien:d.sicher.length}));
export async function zurueckholen(id, kern){ const d = [...L.dbs].reverse().find(x => x.id === id && x.geloescht && (!kern || x.kern === kern)); if (!d) throw new Hinweis('Die ist schon endgültig weg.'); await nacheinander(d, () => wiederDa(d)); }
async function wiederDa(d){ const id = d.id; if (!d.geloescht || !L.dbs.includes(d)) throw new Hinweis('Die ist schon endgültig weg.'); if (db(id)) throw new Hinweis('Es gibt inzwischen eine neue mit diesem Namen.'); if (d.eigen) await server(d); await dienste(d); delete d.geloescht; await tor(); passierte(d.id, d.name, 'Wieder da'); }
const ganzWeg = d => nacheinander(d, async () => { if (!d.geloescht || !L.dbs.includes(d)) return; await endgueltig(d); L.dbs = L.dbs.filter(x => x !== d); sofort(); });
/* Klemmt eine, kommen die anderen trotzdem dran. Die Klemmende ist in der nächsten Nacht wieder an der Reihe */
export async function aufraeumen(){ for (const d of L.dbs.filter(x => x.geloescht && Date.now() - x.geloescht > WOCHE)) await ganzWeg(d).catch(e => console.error('Aufräumen', d.id, e.message)); }
/* Von Hand und sofort: eine gelöschte Datenbank, auf Wunsch samt ihren Sicherungen, oder Sicherungen, zu denen es keine Datenbank mehr gibt. Eine laufende trifft es nie */
export async function sofortWeg(kern, kopien){
  da(); const d = L.dbs.find(x => x.kern === kern); if (d && !d.geloescht) throw new Hinweis('Diese Datenbank ist nicht gelöscht.'); fremde.wann = 0; const f = d ? null : fremdeSuchen().find(x => x.kern === kern); if (!d && !f) throw new Hinweis('Die ist schon endgültig weg.');
  const n = d ? d.name : f.name; if (d){ await ganzWeg(d); if (L.dbs.includes(d)) throw new Hinweis('Diese Datenbank ist gerade wieder da.'); } if (kopien) fs.rmSync(path.join(ORT, kern), {recursive:true, force:true}); fremde.wann = 0; passierte('', n, d ? kopien ? 'Endgültig gelöscht, mit Sicherungen' : 'Endgültig gelöscht' : 'Sicherungen gelöscht');
}

/* Tabellen */
const FEHLER = {'25006':'Der Platz dieser Datenbank ist voll. Lösch etwas oder gib ihr mehr Platz.', '22P02':'Ein Wert passt nicht zur Spalte.', '22007':'Das Datum stimmt so nicht. Schreib es wie 29.12.2026.', '22008':'Dieses Datum gibt es nicht.', '22003':'Die Zahl ist zu groß.', '23502':'Ein Feld darf nicht leer bleiben', '23505':'Diesen Wert gibt es schon, er darf nur einmal vorkommen.', '23503':'Dieser Eintrag hängt mit einer anderen Tabelle zusammen.', '23514':'Der Wert ist hier nicht erlaubt.', '42P07':'Eine Tabelle mit dem Namen gibt es schon.', '42701':'Zwei Spalten heißen gleich.', '57014':'Das hat zu lange gedauert und wurde abgebrochen.'};
const TAGE = [1082, 1114, 1184], iso = v => v.trim().replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)/, (_, t, m, j) => (j.length === 2 ? '20' + j : j) + '-' + m.padStart(2, '0') + '-' + t.padStart(2, '0'));
const deuten = e => { if (e instanceof Hinweis || !e.code) throw e; if (FEHLER[e.code]) throw new Hinweis(FEHLER[e.code] + (e.code === '23502' && e.column ? ': ' + e.column + '.' : '')); throw new Hinweis('Die Datenbank sagt: ' + e.message); };
const ART = {16:'janein', 20:'zahl', 21:'zahl', 23:'zahl', 700:'zahl', 701:'zahl', 1700:'zahl', 1082:'tag'};
const werte = {getTypeParser:o => o === 16 ? v => v === 't' : v => v};
async function tabellenVon(c){
  const {rows} = await c.query(`select c.oid::int as oid, c.relname as name, c.reltuples::bigint::text as etwa from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and not exists (select 1 from pg_depend x where x.objid=c.oid and x.deptype='e') order by c.relname`), l = [];
  for (const t of rows) l.push({name:t.name, zeilen:Number(t.etwa) > 100000 ? Number(t.etwa) : Number((await c.query('select count(*)::int as n from public.' + ident(t.name))).rows[0].n)});
  return l;
}
async function spaltenVon(c, t){
  const {rows} = await c.query(`select a.attname as name, a.atttypid::int as oid, format_type(a.atttypid,a.atttypmod) as typ, col_description(a.attrelid,a.attnum) as notiz, not a.attnotnull as leer, (a.attidentity<>'' or a.attgenerated<>'' or a.atthasdef) as von_selbst, a.attidentity='a' or a.attgenerated<>'' as fest, coalesce(a.attnum = any(i.indkey), false) as pk, coalesce(i.indnkeyatts, 0)::int as pkn from pg_attribute a left join pg_index i on i.indrelid=a.attrelid and i.indisprimary where a.attrelid=to_regclass($1) and a.attnum>0 and not a.attisdropped order by coalesce(a.attnum = any(i.indkey), false) desc, a.attnum`, ['public.' + ident(t)]);
  if (!rows.length) throw new Hinweis('Diese Tabelle gibt es nicht mehr.');
  return rows.map(r => ({...r, art:r.notiz === 'Betrag' ? 'geld' : ART[r.oid] || 'text'}));
}
export const tabellen = d => besitzer(d, tabellenVon).catch(deuten);
export const zeilen = (d, t, suche, ab) => besitzer(d, async c => {
  const s = await spaltenVon(c, t), T = 'public.' + ident(t), pk = s.length && s[0].pkn === 1 ? s[0] : null, q = iso(String(suche || '')), w = q ? ' where ' + s.map(x => ident(x.name) + '::text ilike $1').join(' or ') : '', a = q ? ['%' + q.replace(/[\\%_]/g, '\\$&') + '%'] : [];
  const gesamt = (await c.query('select count(*)::int as n from ' + T)).rows[0].n, treffer = q ? (await c.query('select count(*)::int as n from ' + T + w, a)).rows[0].n : gesamt;
  const r = await c.query({text:'select ' + s.map(x => ident(x.name)).join(',') + ' from ' + T + w + (pk ? ' order by ' + ident(pk.name) + ' desc' : '') + ' limit 100 offset ' + Math.max(0, Number(ab) | 0), values:a, rowMode:'array', types:werte});
  return {spalten:s.map(x => ({name:x.name, art:x.art, leer:x.leer, vonSelbst:x.von_selbst, fest:x.fest})), schluessel:!!pk, gesamt, treffer, zeilen:r.rows};
}).catch(deuten);
async function felder(c, t, w){ const s = await spaltenVon(c, t), l = []; for (const x of s){ if (x.fest || !Object.hasOwn(w, x.name)) continue; let v = w[x.name]; if (x.art !== 'janein'){ v = v === null || v === undefined ? '' : String(v); if (istZahl(x.art)) { v = v.trim(); if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.'); } else if (TAGE.includes(x.oid)) v = iso(v); if (v === ''){ if (x.von_selbst && x.pk) continue; if (x.leer) v = null; else if (x.von_selbst) continue; else if (x.art !== 'text' || x.oid !== 25) throw new Hinweis('Bei „' + x.name + '“ fehlt noch etwas.'); } } l.push([x, v]); } return {s, l}; }
const istZahl = a => a === 'zahl' || a === 'geld';
export const zeileNeu = (d, t, w) => besitzer(d, async c => { const {l} = await felder(c, t, w); await c.query('insert into public.' + ident(t) + (l.length ? ' (' + l.map(x => ident(x[0].name)).join(',') + ') values (' + l.map((x, i) => '$' + (i + 1) + '::text::' + x[0].typ).join(',') + ')' : ' default values'), l.map(x => x[1])); L.getan.fuellen = true; passierte(d.id, d.name, 'Neuer Eintrag in „' + t + '“'); }).catch(deuten);
async function pkVon(c, t){ const s = await spaltenVon(c, t); if (s[0].pkn !== 1) throw new Hinweis('Diese Tabelle hat keine eindeutige Nummer. Ihre Zeilen kannst du nur mit „Abfragen“ ändern.'); return s[0]; }
export const zeileAendern = (d, t, k, w) => besitzer(d, async c => { const p = await pkVon(c, t), {l} = await felder(c, t, w); if (!l.length) return; const r = await c.query('update public.' + ident(t) + ' set ' + l.map((x, i) => ident(x[0].name) + '=$' + (i + 1) + '::text::' + x[0].typ).join(',') + ' where ' + ident(p.name) + '=$' + (l.length + 1) + '::text::' + p.typ, [...l.map(x => x[1]), String(k)]); if (!r.rowCount) throw new Hinweis('Die Zeile gibt es nicht mehr.'); passierte(d.id, d.name, 'Tabelle „' + t + '“ geändert'); }).catch(deuten);
export const zeileWeg = (d, t, k) => aufraeumer(d, async c => { const p = await pkVon(c, t), r = await c.query('delete from public.' + ident(t) + ' where ' + ident(p.name) + '=$1::text::' + p.typ + ' returning to_jsonb(' + ident(t) + ') as z', [String(k)]); if (!r.rowCount) throw new Hinweis('Die Zeile gibt es nicht mehr.'); passierte(d.id, d.name, 'Zeile aus „' + t + '“ gelöscht'); return r.rows[0].z; }).catch(deuten);
export const zeileZurueck = (d, t, z) => besitzer(d, async c => { const s = (await spaltenVon(c, t)).filter(x => Object.hasOwn(z, x.name)), n = s.map(x => ident(x.name)).join(','); await c.query('insert into public.' + ident(t) + ' (' + n + ') overriding system value select ' + n + ' from jsonb_populate_record(null::public.' + ident(t) + ', $1::jsonb)', [JSON.stringify(z)]); }).catch(deuten);
const TYP = {text:'text', zahl:'numeric', geld:'numeric(12,2)', janein:'boolean not null default false', tag:'date'};
export const tabelleNeu = (d, n, sp) => { const t = kurz(n).replace(/-/g, '_'); if (!t) throw new Hinweis('Ein Name fehlt noch.'); const s = (Array.isArray(sp) ? sp : []).map(x => [kurz(x.name).replace(/-/g, '_'), x.art]).filter(x => x[0]); if (!s.length) throw new Hinweis('Gib mindestens eine Spalte an.'); if (s.some(x => x[0] === 'id')) throw new Hinweis('„id“ legt Valv selbst an. Nimm einen anderen Namen.'); if (s.some(x => !Object.hasOwn(TYP, x[1]))) throw new Hinweis('Diese Art gibt es nicht.');
  return besitzer(d, async c => { await c.query('begin'); await c.query('create table public.' + ident(t) + ' (id bigint generated always as identity primary key, ' + s.map(x => ident(x[0]) + ' ' + TYP[x[1]]).join(', ') + ')'); for (const x of s) if (x[1] === 'geld') await c.query('comment on column public.' + ident(t) + '.' + ident(x[0]) + " is 'Betrag'"); await c.query('alter table public.' + ident(t) + ' enable row level security'); await c.query('commit'); passierte(d.id, d.name, 'Tabelle „' + t + '“ angelegt'); return t; }).catch(deuten); };
export const abfrage = (d, sql) => aufraeumer(d, async c => {
  let r = await c.query({text:String(sql).slice(0, 100000), rowMode:'array', types:werte}); if (Array.isArray(r)) r = r.at(-1);
  if (!/^(SELECT|SHOW|EXPLAIN|WITH|FETCH|VALUES)$/.test(r.command || '')) passierte(d.id, d.name, 'Mit einer Abfrage geändert');
  return {befehl:r.command, betroffen:r.rowCount, spalten:(r.fields || []).map(f => [f.name, ART[f.dataTypeID] || 'text']), zeilen:(r.rows || []).slice(0, 200), gesamt:(r.rows || []).length};
}).catch(deuten);

/* Leute */
const auth = async (d, weg, o = {}) => { const r = await fetch('http://' + name(d, 'auth') + ':9999' + weg, {...o, headers:{Authorization:'Bearer ' + ausweis(d, 'service_role'), 'Content-Type':'application/json'}, signal:AbortSignal.timeout(15000)}), j = await r.json().catch(() => ({})); if (!r.ok) throw new Hinweis(j.error_code === 'email_exists' ? 'Diese E-Mail ist schon dabei.' : j.error_code === 'weak_password' ? 'Das Passwort braucht mindestens 10 Zeichen.' : 'Das ging nicht: ' + (j.msg || r.status)); return j; };
export const leute = async d => ((await auth(d, '/admin/users?per_page=200')).users || []).map(u => ({id:u.id, name:u.user_metadata?.name || u.email || 'Ohne Namen', mail:u.email || '', zuletzt:u.last_sign_in_at ? Date.parse(u.last_sign_in_at) : 0}));
export async function einladen(d, w){ const n = String(w.name || '').trim(), m = String(w.mail || '').trim().toLowerCase(); if (!n) throw new Hinweis('Der Name fehlt noch.'); if (!/^\S+@\S+\.\S+$/.test(m)) throw new Hinweis('Die E-Mail stimmt noch nicht ganz.'); if (String(w.passwort || '').length < 10) throw new Hinweis('Das Passwort braucht mindestens 10 Zeichen.'); const u = await auth(d, '/admin/users', {method:'POST', body:JSON.stringify({email:m, password:w.passwort, email_confirm:true, user_metadata:{name:n}})}); passierte(d.id, d.name, n + ' kann sich anmelden'); return {id:u.id}; }
export const ausladen = (d, id) => { if (!/^[0-9a-f-]{36}$/.test(id)) throw new Hinweis('Diese Person gibt es nicht.'); return auth(d, '/admin/users/' + id, {method:'DELETE'}); };
/* Dürfen sich Fremde selbst ein Konto anlegen? Bei neuen Datenbanken nein. Ältere ohne diese Angabe bleiben, wie sie waren */
export async function offen(d, an){ d.offen = !!an; merk(); await dienste(d); await bereit(d); }
export async function weg(d, an){ d.wege = [false, !!an, false]; merk(); await dienste(d); await bereit(d); }

/* Dateien */
const lager = async (d, weg, o = {}) => { const r = await fetch('http://' + name(d, 'dateien') + ':5000' + weg, {signal:AbortSignal.timeout(600000), ...o, headers:{Authorization:'Bearer ' + ausweis(d, 'service_role'), ...(o.headers || {})}}); if (!r.ok){ const j = await r.json().catch(() => ({})); throw new Hinweis(/exists|Duplicate/i.test(j.message + j.error) ? 'Das gibt es schon.' : /exceeded/i.test(j.message) ? 'Die Datei ist zu groß, höchstens 500 MB.' : 'Das ging nicht: ' + (j.message || r.status)); } return r; };
const json = o => ({method:'POST', ...o, headers:{'Content-Type':'application/json'}, body:JSON.stringify(o.body)});
export const ordner = d => chef(d, d.pg, async c => (await c.query(`select b.id, b.public as offen, count(o.id)::int as zahl, coalesce(sum((o.metadata->>'size')::bigint),0)::float8 as bytes from storage.buckets b left join storage.objects o on o.bucket_id=b.id group by b.id, b.public, b.created_at order by b.created_at`)).rows.map(b => ({...b, name:d.ordner[b.id] || b.id})));
export async function ordnerNeu(d, n, offen){ n = String(n || '').trim().slice(0, 60); const id = kurz(n); if (!id) throw new Hinweis('Ein Name fehlt noch.'); await lager(d, '/bucket', json({body:{id, name:id, public:!!offen}})).catch(e => { throw e.message === 'Das gibt es schon.' ? new Hinweis('Den Ordner gibt es schon.') : e; }); d.ordner[id] = n; merk(); passierte(d.id, d.name, 'Ordner „' + n + '“ angelegt'); }
const ordnerDa = o => { if (!/^[\w.-]+$/.test(o || '')) throw new Hinweis('Diesen Ordner gibt es nicht.'); return o; };
export const ordnerOffen = (d, o, offen) => lager(d, '/bucket/' + ordnerDa(o), json({method:'PUT', body:{id:o, name:o, public:!!offen}}));
export const dateien = (d, o) => chef(d, d.pg, async c => (await c.query("select name, coalesce((metadata->>'size')::float8,0) as bytes, extract(epoch from created_at)*1000 as wann from storage.objects where bucket_id=$1 order by created_at desc limit 500", [o])).rows.map(x => ({...x, wann:Number(x.wann)})));
export const pfad = n => { const s = String(n).split('/').filter(x => x && x !== '..' && x !== '.').map(x => x.normalize('NFC').replace(/[äöüÄÖÜß]/g, z => ({ä:'ae',ö:'oe',ü:'ue',Ä:'Ae',Ö:'Oe',Ü:'Ue',ß:'ss'})[z]).replace(/[^\w.() -]/g, '_')).join('/'); if (!s) throw new Hinweis('Der Dateiname fehlt.'); return s; };
const url = (o, n) => '/object/' + ordnerDa(o) + '/' + n.split('/').map(encodeURIComponent).join('/');
const VOLL = 'Der Platz dieser Datenbank ist voll. Lösch etwas oder gib ihr mehr Platz.';
export async function dateiNeu(d, o, n, art, strom){ if (d.voll) throw new Hinweis(VOLL); n = pfad(n); await lager(d, url(o, n), {method:'POST', headers:{'Content-Type':art || 'application/octet-stream', 'x-upsert':'false'}, body:strom, duplex:'half'}); passierte(d.id, d.name, '„' + n + '“ hochgeladen'); }
export const dateiHolen = (d, o, n) => lager(d, url(o, n));
export const dateiWeg = (d, o, n) => lager(d, url(o, n), {method:'DELETE'});

/* Sicherungen: die ganze Datenbank mit Logins und dazu alle Dateien. Sie liegen als Ordner auf dem PC. */
const ORT = '/sicherungen', BEHALTEN = 14, laeuft = new Map();
const nacheinander = (d, tun) => { const x = (laeuft.get(d.kern) || Promise.resolve()).then(tun); laeuft.set(d.kern, x.catch(() => {})); return x; };
const lauf = (p, a) => new Promise((g, s) => { const k = spawn(p, a, {stdio:['ignore', 'ignore', 'pipe']}); let e = ''; k.stderr.on('data', x => e += x); k.on('error', s); k.on('close', c => c ? s(new Error(p + ': ' + e.slice(-400))) : g()); });
const marke = w => new Date(w).toLocaleString('sv-SE').replace(' ', '_').replace(/:/g, '-');
export const sichern = d => nacheinander(d, () => sichern1(d));
async function sichern1(d, vorher){
  if (!vorher) da(); let wann = Date.now(); while (fs.existsSync(path.join(ORT, d.kern, marke(wann)))) wann += 1000; const n = d.kern + '/' + marke(wann), ziel = path.join(ORT, n), neu = ziel + '.unfertig'; fs.mkdirSync(neu, {recursive:true});
  try {
    await docker(['exec', '-e', 'PGPASSWORD', dbHost(d), 'pg_dump', '-h', '127.0.0.1', '-U', 'supabase_admin', '-Fc', '-d', d.pg], {aus:fs.createWriteStream(neu + '/datenbank.dump'), ms:3600000, geheim:{PGPASSWORD:admin(d)}});
    await lauf('tar', ['--xattrs', '--xattrs-include=user.*', '-cf', neu + '/dateien.tar', '-C', '/dateien/' + d.kern, '.']);
    fs.writeFileSync(neu + '/info.json', JSON.stringify({name:d.name, wann, bytes:fs.statSync(neu + '/datenbank.dump').size + fs.statSync(neu + '/dateien.tar').size, ordner:d.ordner, offen:d.offen !== false}, null, 1));
    fs.renameSync(neu, ziel);
  } catch (e){ fs.rmSync(neu, {recursive:true, force:true}); throw e.code === 'ENOSPC' ? new Hinweis('Zum Sichern ist kein Platz mehr auf ' + (SERVER ? 'dem Server.' : 'dem PC.')) : e; }
  if (SERVER) nurIch(ziel);
  d.sicher.unshift({wann, ort:n}); for (const alt of d.sicher.splice(BEHALTEN)) fs.rmSync(path.join(ORT, alt.ort), {recursive:true, force:true}); sofort(); return n;
}
/* In einer Sicherung stehen auch Passwörter und Schlüssel. Auf dem Server darf sie nur der Verwalter lesen */
const nurIch = o => { fs.chmodSync(o, 0o700); for (const x of fs.readdirSync(o)) fs.chmodSync(path.join(o, x), 0o600); };
/* Einstellungen, Code, Fassungen und alle Schlüssel von Ole und Valv. Nur auf dem Server, auf dem PC lägen sie sonst offen im Ordner */
const EIGEN = 'smedja-und-valv', EIGEN_BEHALTEN = 7;
async function eigenesSichern(){
  sofort(); const wann = Date.now(), o = path.join(ORT, EIGEN), ziel = path.join(o, marke(wann)), neu = ziel + '.unfertig'; fs.mkdirSync(neu, {recursive:true, mode:0o700});
  try { fs.copyFileSync('/daten/stand.json', neu + '/stand.json'); await lauf('tar', ['--exclude=./stand.json', '--exclude=./stand.json.neu', '--exclude=./bau', '--exclude=./eingang', '--exclude=./eintritt', '--exclude=./buildx', '--exclude=./halt-*', '--warning=no-file-changed', '-cf', neu + '/daten.tar', '-C', '/daten', '.']); fs.writeFileSync(neu + '/info.json', JSON.stringify({art:'einstellungen', wann}, null, 1)); fs.renameSync(neu, ziel); nurIch(ziel); L.eigenGesichert = wann; }
  catch (e){ fs.rmSync(neu, {recursive:true, force:true}); throw e; }
  for (const x of fs.readdirSync(o).filter(x => /^\d{4}-[\d_-]+$/.test(x)).sort().slice(0, -EIGEN_BEHALTEN)) fs.rmSync(path.join(o, x), {recursive:true, force:true}); sofort();
}
/* Von Hand oder nachts: alles Neue danach aufs NAS */
const neueste = () => Math.max(L.eigenGesichert || 0, ...L.dbs.flatMap(d => d.sicher.map(s => s.wann)));
export const aufsNas = () => nas.kopieren(neueste());

/* Sicherungen, die zu keiner Datenbank hier gehören: von einem anderen Gerät oder von etwas längst Gelöschtem */
const STEMPEL = /^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d$/; let fremde = {wann:0, l:[]};
function fremdeSuchen(){
  /* Auf dem PC nur in einem ganz leeren Valv, sonst stünde dort jede längst gelöschte Datenbank wieder da */
  if (!SERVER && L.dbs.length) return []; if (Date.now() - fremde.wann < 5000) return fremde.l; const l = [];
  try { for (const kern of fs.readdirSync(ORT)){ if (!/^[a-z0-9]+(-[a-z0-9]+)*-[0-9a-f]{6}$/.test(kern) || L.dbs.some(d => d.kern === kern)) continue;
    const s = fs.readdirSync(path.join(ORT, kern)).filter(x => STEMPEL.test(x)).map(x => { try { const o = path.join(ORT, kern, x), i = JSON.parse(fs.readFileSync(o + '/info.json', 'utf8')); return fs.existsSync(o + '/datenbank.dump') && fs.existsSync(o + '/dateien.tar') && Number.isFinite(i.wann) ? {wann:i.wann, ort:kern + '/' + x, offen:i.offen !== false, name:String(i.name || kern).slice(0, 60)} : null; } catch { return null; } }).filter(Boolean).sort((a, b) => b.wann - a.wann); if (s.length) l.push({kern, name:s[0].name, sicher:s}); } } catch {}
  fremde = {wann:Date.now(), l}; return l;
}
/* Legt die Datenbank mit ihrer alten Kennung neu an und spielt die Sicherung hinein. Geht es schief, ist alles Halbfertige wieder weg, die Sicherung bleibt */
export async function einlesen(kern, wann){
  da(); fremde.wann = 0; const f = fremdeSuchen().find(x => x.kern === kern), s = f && (f.sicher.find(x => x.wann === wann) || f.sicher[0]); if (!s) throw new Hinweis('Diese Sicherung ist nicht mehr da oder schon eingelesen.');
  /* Liegt die Datenbank selbst noch in Postgres, nie darüber schreiben: Dann fehlt nur ihr Eintrag hier */
  if (await still(['volume', 'inspect', bandDaten({kern}), '-f', 'x']) !== null) throw new Hinweis('Diese Datenbank liegt noch in Valv, nur ihr Eintrag fehlt. Schick Claude diese Meldung, damit nichts überschrieben wird.');
  let name = s.name; for (let i = 2; db(kurz(name)) || VERGEBEN.includes(kurz(name)) || !kurz(name); i++) name = (kurz(s.name) ? s.name.slice(0, 50) : 'Datenbank') + ' ' + i;
  const d = await anlegen(name, true, kern); d.offen = s.offen; d.sicher = f.sicher.map(({wann, ort}) => ({wann, ort})); fremde.wann = 0;
  try { tut.text = 'Die Sicherung wird eingelesen.'; await nacheinander(d, () => zurueck1(d, s.wann, true)); return d; }
  catch (e){ console.error('Einlesen', e); L.dbs = L.dbs.filter(x => x !== d); L.passiert = L.passiert.filter(x => !(x[1] === d.id && x[0] >= d.wann)); sofort(); await tor().catch(() => {}); await endgueltig(d).catch(x => console.error(x.message)); throw e instanceof Hinweis ? e : new Hinweis('Diese Sicherung ließ sich nicht einlesen. Sie liegt unverändert im Ordner „Sicherungen“.'); } finally { tut.text = ''; }
}
export const zurueckspielen = (d, wann) => nacheinander(d, () => zurueck1(d, wann));
async function zurueck1(d, wann, frisch){
  const s = d.sicher.find(x => x.wann === wann), ort = s && path.join(ORT, s.ort); if (!s || !fs.existsSync(ort + '/datenbank.dump') || !fs.existsSync(ort + '/dateien.tar')) throw new Hinweis('Diese Sicherung liegt nicht mehr im Ordner „Sicherungen“.');
  /* Erst alles daneben aufbauen und prüfen, dann tauschen. Geht etwas schief, bleibt der jetzige Stand unberührt. */
  const info = JSON.parse(fs.readFileSync(ort + '/info.json', 'utf8')), halt = fs.mkdtempSync('/daten/halt-'), neu = (d.pg + '_n').slice(-60), alt = (d.pg + '_a').slice(-60), D = '/dateien/' + d.kern, Dn = D + '.neu', Da = D + '.alt';
  fs.rmSync(halt, {recursive:true}); await chef(d, 'postgres', async c => { await c.query('drop database if exists ' + ident(neu) + ' with (force)'); await c.query('create database ' + ident(neu) + ' template template0'); });
  try {
    await docker(['exec', '-i', '-e', 'PGPASSWORD', dbHost(d), 'pg_restore', '-h', '127.0.0.1', '-U', 'supabase_admin', '--exit-on-error', '-d', neu], {ein:fs.createReadStream(ort + '/datenbank.dump'), ms:3600000, geheim:{PGPASSWORD:admin(d)}});
    fs.rmSync(Dn, {recursive:true, force:true}); fs.mkdirSync(Dn); await lauf('tar', ['--xattrs', '--xattrs-include=user.*', '-xpf', ort + '/dateien.tar', '-C', Dn]); await dbRechte(d, neu);
  } catch (e){ await chef(d, 'postgres', c => c.query('drop database if exists ' + ident(neu) + ' with (force)')).catch(() => {}); fs.rmSync(Dn, {recursive:true, force:true}); throw e; }
  if (!frisch) await sichern1(d);
  await dienstWeg(d);
  try {
    await chef(d, 'postgres', async c => { await c.query('drop database if exists ' + ident(alt) + ' with (force)'); await c.query('alter database ' + ident(d.pg) + ' allow_connections false'); await c.query('select pg_terminate_backend(pid) from pg_stat_activity where datname=$1', [d.pg]); await c.query('alter database ' + ident(d.pg) + ' rename to ' + ident(alt));
      try { await c.query('alter database ' + ident(neu) + ' rename to ' + ident(d.pg)); } catch (e){ await c.query('alter database ' + ident(alt) + ' rename to ' + ident(d.pg)); throw e; } });
    fs.rmSync(Da, {recursive:true, force:true}); fs.renameSync(D, Da); fs.renameSync(Dn, D); d.ordner = info.ordner || d.ordner;
  } finally { await chef(d, 'postgres', c => c.query('alter database ' + ident(d.pg) + ' allow_connections true')).catch(() => {}); await dienste(d); }
  await bereit(d); await chef(d, 'postgres', c => c.query('drop database if exists ' + ident(alt) + ' with (force)')); fs.rmSync(Da, {recursive:true, force:true});
  passierte(d.id, d.name, frisch ? 'Aus einer Sicherung eingelesen' : 'Sicherung zurückgespielt'); sofort();
}
/* Jede Nacht um 2. War der PC da aus, wird es beim nächsten Start nachgeholt. */
export async function nacht(){
  if (!bereitschaft.da) return; const j = new Date(), z = new Date(j); z.setHours(2, 0, 0, 0); if (z > j) z.setDate(z.getDate() - 1); if (L.nacht >= z.getTime()) return;
  const l = L.dbs.filter(d => !d.geloescht && d.wann < z.getTime()); let schlecht = 0; L.nacht = z.getTime(); merk();
  for (const d of l) await sichern(d).catch(e => { schlecht++; console.error('Sicherung', d.id, e.message); passierte(d.id, d.name, 'Sicherung ging nicht'); });
  if (SERVER && (L.apps.length || L.dbs.length)) await eigenesSichern().catch(e => { schlecht++; console.error('Einstellungen sichern', e.message); passierte('', NAME.smedja + ' und Valv', 'Sicherung der Einstellungen ging nicht'); });
  if (l.length && !schlecht) passierte('', 'Alle Datenbanken', 'Nächtliche Sicherung fertig'); await aufraeumen();
}
export async function neuerSchluessel(d){ d.jwt = zufall(32); d.jwtSeit = Date.now(); sofort(); await dienste(d); await bereit(d); passierte(d.id, d.name, 'Neuer Schlüssel'); }

/* Mehr oder weniger Arbeitsspeicher, geht im laufenden Betrieb */
export async function speicherVon(d, n){
  n = Number(n); if (!DB_STUFEN.includes(n)) throw new Hinweis('Diese Größe gibt es hier nicht.'); if (!d.eigen) throw new Hinweis('Diese Datenbank ist noch nicht umgezogen.');
  const jetzt = (messwerte.get(name(d, 'db'))?.ram || 0)/1048576; if (jetzt > (n - DB_REST)*.9) throw new Hinweis('So wenig geht gerade nicht, sie braucht schon mehr.'); d.mb = n; sofort(); await server(d);
}
const PLATTEN = [...new Set([1, 5, 10, 20, 50].map(n => n*1024).concat(DB_PLATTE))].sort((x, y) => x - y), platteVon = d => (d.platte || DB_PLATTE)*1048576;
export async function platteSetzen(d, n){ n = Number(n); if (!PLATTEN.includes(n)) throw new Hinweis('Diese Größe gibt es hier nicht.'); if (!d.eigen) throw new Hinweis('Diese Datenbank ist noch nicht umgezogen.'); d.platte = n; sofort(); merker.delete(d.kern); await fuellstand(d); }
/* Docker kann den Platz eines Speicherorts nicht begrenzen. Darum misst Valv jede Minute nach. Ist er voll, geht Lesen, Löschen und Anmelden weiter, nur Neues wird abgelehnt */
async function fuellstand(d){
  let x = await zahlen(d); if (!x.bytes) return;
  /* Gelöschtes gibt Postgres erst nach dem Zusammenschieben wieder her */
  if (d.voll && x.bytes >= platteVon(d)){ await chef(d, d.pg, async c => { for (const t of (await c.query('select schemaname as s, relname as t from pg_stat_user_tables where n_dead_tup > 100 and n_dead_tup > n_live_tup/10')).rows) await c.query('vacuum full ' + ident(t.s) + '.' + ident(t.t)); }); merker.delete(d.kern); x = await zahlen(d); }
  const voll = x.bytes >= platteVon(d); if (voll === !!d.voll) return;
  await chef(d, 'postgres', async c => { await c.query('alter role ' + ident(d.pg) + ' in database ' + ident(d.pg) + (voll ? ' set default_transaction_read_only to on' : ' reset default_transaction_read_only')); await c.query('select pg_terminate_backend(pid) from pg_stat_activity where usename=$1', [d.pg]); });
  if (voll) d.voll = true; else delete d.voll; sofort(); await tor(); passierte(d.id, d.name, voll ? 'Platz ist voll, nimmt nichts Neues an' : 'Hat wieder Platz');
}
export async function wachen(){ if (bereitschaft.da) for (const d of L.dbs) if (d.eigen && !d.geloescht) await fuellstand(d).catch(e => console.error('Platz', d.id, e.message)); }
const TEILE = ['db', 'auth', 'rest', 'dateien'], kleinerServer = d => { const l = TEILE.map(w => messwerte.get(name(d, w))).filter(Boolean); return {eigen:!!d.eigen, ram:l.reduce((a, x) => a + x.ram, 0), cpu:Math.round(l.reduce((a, x) => a + x.cpu, 0)*10)/10, mb:groesseVon(d), kerne:KERNE, platte:platteVon(d), voll:!!d.voll}; };

/* Kennzahlen für die Startseite, höchstens alle paar Sekunden frisch */
const merker = new Map();
async function zahlen(d){
  const m = merker.get(d.kern); if (m && Date.now() - m.wann < 4000) return m.x;
  const x = await chef(d, d.pg, async c => ({tabellen:await tabellenVon(c), leute:(await c.query('select count(*)::int as n from auth.users where deleted_at is null')).rows[0].n, bytes:Number((await c.query("select pg_database_size(current_database())::float8 + coalesce((select sum((metadata->>'size')::bigint) from storage.objects),0) as n")).rows[0].n)})).catch(() => m?.x || {tabellen:[], leute:0, bytes:0});
  merker.set(d.kern, {wann:Date.now(), x}); return x;
}
export const frisch = d => merker.delete(d.kern);
export async function stand(){
  const l = L.dbs.filter(d => !d.geloescht), z = bereitschaft.da ? await Promise.all(l.map(zahlen)) : l.map(() => ({tabellen:[], leute:0, bytes:0})); let platz = null; try { const s = fs.statfsSync(ORT); platz = {ganz:s.blocks*s.bsize, frei:s.bavail*s.bsize}; } catch {}
  return {bereit:bereitschaft, gezaehlt:gezaehltSeit(), wach:wach(), platz, nas:SERVER ? nas.lage() : null, stufen:DB_STUFEN, platten:PLATTEN, weg:weggeraeumt(), fremd:fremdeSuchen().map(f => ({kern:f.kern, name:f.name, sicher:f.sicher.slice(0, 14).map(s => s.wann)})), datenbanken:l.map((d, i) => ({id:d.id, name:d.name, form:d.form, verbunden:d.verbunden, app:L.apps.some(a => a.id === d.id && !a.geloescht), sicher:d.sicher.map(s => s.wann), wege:d.wege, offen:d.offen !== false, stunden:d.stunden, adresse:adresse(d), server:kleinerServer(d), ...z[i]}))};
}
