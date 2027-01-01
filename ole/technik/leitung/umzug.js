/* Umzug vom PC auf den Server: auf dem PC alles still machen und festhalten, was da ist. Auf dem Server vergleichen, Apps neu bauen und alte Adressen finden.
   Das Einpacken und Auspacken selbst macht umzug-lauf.js, solange alles steht. */
import fs from 'node:fs';
import {L, sofort, Hinweis, ENDUNG, SCHEMA, SERVER, HINTEN, vorn, app, NAME, ORT, FRUEHER, passierte} from './lager.js';
import {still} from './docker.js';
import * as valv from './valv.js';
import * as smedja from './smedja.js';
import {paket} from './umzug-lauf.js';
export const ruhe = {an:false};
if (!SERVER) fs.rmSync('/daten/umzug.json', {force:true});
const da = () => L.dbs.filter(d => !d.geloescht);

/* Auf dem PC: Zuerst gehen die Apps und die Dienste aus. Erst dann wird gesichert und gezählt, sonst schreibt noch jemand dazwischen */
export async function vorbereiten(){
  if (SERVER) throw new Hinweis('Das hier ist schon der Server.'); if (ruhe.an) throw new Hinweis('Es wird gerade schon eingepackt.');
  if (!valv.bereitschaft.da) throw new Hinweis('Valv richtet sich gerade noch ein. Versuch es in einer Minute nochmal.');
  if (L.fassungen.some(f => f.stand === 'laeuft')) throw new Hinweis('Es wird gerade eine App gebaut. Warte, bis sie fertig ist.');
  if (da().some(d => !d.eigen)) throw new Hinweis('Eine Datenbank hat noch keinen eigenen Server. Schick Claude diese Meldung.');
  ruhe.an = true;
  try {
    const on = L.fassungen.filter(f => f.stand === 'online' && f.behaelter); if (on.length) await still(['stop', '-t', '10', ...on.map(f => f.behaelter)]);
    const dbs = []; for (const d of da()){ await valv.dienstAus(d); await valv.sichern(d); dbs.push({kern:d.kern, id:d.id, name:d.name, inhalt:await valv.inhalt(d, d.pg), dateien:await valv.dateiSummen(d)}); }
    sofort(); fs.writeFileSync('/daten/umzug.json', JSON.stringify({art:1, wann:Date.now(), paket:paket(), rechner:process.arch, dbs, apps:L.apps.filter(a => !a.geloescht).map(a => ({id:a.id, name:a.name, aus:!!a.aus, nummer:L.fassungen.find(f => f.p === a.kern && f.stand === 'online')?.nummer || 0}))}), {mode:0o600});
    return {datenbanken:dbs.length, apps:L.apps.filter(a => !a.geloescht).length};
  } catch (e){ await zurueck(); throw e; }
}
/* Ging das Einpacken schief, läuft alles wie vorher weiter */
export async function zurueck(){ fs.rmSync('/daten/umzug.json', {force:true}); await valv.einrichten().catch(e => console.error('Umzug', e.message)); await smedja.anhaengen().catch(e => console.error('Umzug', e.message)); ruhe.an = false; }

/* Auf dem Server, einmal je Datenbank und bevor ihre Dienste zum ersten Mal schreiben: Ist alles angekommen? */
valv.haken.vorDiensten = async d => {
  const u = L.umzug; if (!u || u.dbs[d.kern]) return;
  if (u.von === 'sicherung'){ const wann = await valv.ausSicherung(d); u.dbs[d.kern] = {name:d.name, wann, ...mengen(await valv.inhalt(d, d.pg), await valv.dateiSummen(d))}; sofort(); return; }
  const alt = JSON.parse(fs.readFileSync('/daten/umzug.json', 'utf8')).dbs.find(x => x.kern === d.kern); if (!alt) return;
  let i, f; try { i = await valv.inhalt(d, d.pg); f = await valv.dateiSummen(d); } catch (e){ console.error('Vergleich', d.id, e.message); u.dbs[d.kern] = {name:d.name, tabellen:0, zeilen:0, leute:0, dateien:0, anders:['Der Vergleich selbst ging nicht']}; sofort(); return; }
  const anders = (x, y) => [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(k => x[k] !== y[k]);
  u.dbs[d.kern] = {name:d.name, ...mengen(i, f), anders:[...anders(alt.inhalt, i), ...anders(alt.dateien, f).map(x => 'Datei ' + x)].slice(0, 50)}; sofort(); console.log('Umzug', d.id, u.dbs[d.kern].anders.length ? 'nicht gleich: ' + u.dbs[d.kern].anders.join(', ') : 'alles gleich');
};
function mengen(i, f){ const t = Object.entries(i).filter(([k, v]) => k.startsWith('public.') && 'n' in JSON.parse(v)), n = k => i[k] ? JSON.parse(i[k]).n : 0; return {tabellen:t.length, zeilen:t.reduce((s, [, v]) => s + JSON.parse(v).n, 0), leute:n('auth.users'), dateien:Object.keys(f).length}; }

const wartend = () => L.apps.filter(a => !a.geloescht && a.umzug), fassungVon = a => L.fassungen.find(f => f.id === a.umzug);
export function stand(){ const u = L.umzug; if (!u || u.weg) return null; const apps = wartend().map(a => ({id:a.id, name:a.name, stand:fassungVon(a)?.stand === 'laeuft' ? 'laeuft' : u.versucht?.includes(a.id) ? 'fehler' : 'wartet'}));
  return {von:u.von, wann:u.wann, dbs:da().map(d => u.dbs[d.kern] ? {id:d.id, ...u.dbs[d.kern]} : {id:d.id, name:d.name, fehlt:true}), apps, hinweise:u.hinweise || [], offen:da().filter(d => d.offen !== false).map(d => d.name), adressen:u.adressen ?? null}; }
/* Alle Apps mit den neuen Adressen bauen. Sie stellen sich von selbst hintereinander an */
export function bauen(){ if (!valv.bereitschaft.da) throw new Hinweis('Valv richtet sich gerade noch ein. Versuch es gleich nochmal.'); const l = wartend().filter(a => fassungVon(a)?.stand !== 'laeuft'); if (!l.length) throw new Hinweis('Es wartet gerade keine App mehr.'); L.umzug.versucht ??= []; let n = 0, letzter; for (const a of l){ try { smedja.umbauen(a); n++; } catch (e){ if (!(e instanceof Hinweis)) throw e; letzter = e; } if (!L.umzug.versucht.includes(a.id)) L.umzug.versucht.push(a.id); } sofort(); if (!n && letzter) throw letzter; return {zahl:n}; }
export const fertig = () => { if (L.umzug){ L.umzug.weg = true; sofort(); fs.rmSync('/daten/umzug.json', {force:true}); } };

/* Alte Adressen in den Daten. Gemeint sind nur die eigenen, also zum Beispiel laden.localhost, nicht jedes localhost */
const namen = () => [...new Set([...L.apps.filter(a => !a.geloescht).map(a => a.id), ...da().map(d => d.id), ...L.adressen.map(x => vorn(x.name)).filter(Boolean), ...Object.values(ORT), ...FRUEHER])].sort((a, b) => b.length - a.length).map(n => n.replace(/\./g, '\\.'));
const muster = () => 'https?:(\\\\?/\\\\?/)((' + namen().join('|') + ')(\\.daten)?)\\.localhost(:[0-9]+)?(?![A-Za-z0-9.-])', NEU = SCHEMA + ':\\1\\2.' + ENDUNG + HINTEN;
const SPALTEN = `select n.nspname as s, c.relname as t, a.attname as a, format_type(a.atttypid, a.atttypmod) as typ from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and a.attnum>0 and not a.attisdropped and a.attgenerated='' and a.atttypid in ('text'::regtype,'varchar'::regtype,'bpchar'::regtype,'json'::regtype,'jsonb'::regtype,'text[]'::regtype,'varchar[]'::regtype) and (n.nspname='public' or (n.nspname='auth' and c.relname='users' and a.attname in ('raw_user_meta_data','raw_app_meta_data'))) order by 1,2,a.attnum`;
const I = valv.ident;
export async function suchen(){
  if (!SERVER) throw new Hinweis('Das geht nur auf dem Server.'); const m = muster(), l = [];
  for (const d of da()) l.push(...await valv.chef(d, d.pg, async c => { const o = []; for (const x of (await c.query(SPALTEN)).rows){ const r = (await c.query(`select count(*)::int as n, min(substring(${I(x.a)}::text from '(?i)https?:[^"'' ]*[.]localhost[^"'' ,}]*')) as b from ${I(x.s)}.${I(x.t)} where ${I(x.a)}::text ~* $1`, [m])).rows[0]; if (r.n) o.push({id:d.id, name:d.name, tabelle:x.s === 'public' ? x.t : 'Leute', spalte:x.a, zahl:r.n, beispiel:String(r.b || '').replace(/\\\//g, '/').slice(0, 160)}); } return o; }));
  if (L.umzug){ L.umzug.adressen = l.reduce((s, x) => s + x.zahl, 0); sofort(); } return {treffer:l};
}
export async function aendern(){
  const {treffer} = await suchen(), m = muster(); let zahl = 0;
  for (const d of da().filter(d => treffer.some(t => t.id === d.id))){ await valv.sichern(d);
    await valv.chef(d, d.pg, async c => { await c.query('begin'); try {
      /* Regeln wie „zuletzt geändert“ sollen davon nichts merken */
      await c.query('set local session_replication_role to replica');
      for (const x of (await c.query(SPALTEN)).rows) zahl += (await c.query(`update ${I(x.s)}.${I(x.t)} set ${I(x.a)} = regexp_replace(${I(x.a)}::text, $1, $2, 'gi')::${x.typ} where ${I(x.a)}::text ~* $1`, [m, NEU])).rowCount;
      await c.query('commit'); } catch (e){ await c.query('rollback'); console.error('Adressen', d.id, e.message); throw new Hinweis('Bei „' + d.name + '“ ließen sich die Adressen nicht ändern. Dort ist alles wie vorher.'); } });
    passierte(d.id, d.name, 'Alte Adressen umgestellt'); }
  return {zahl, treffer:(await suchen()).treffer};
}
