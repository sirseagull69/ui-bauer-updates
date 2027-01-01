/* Ole: hochgeladene Ordner bauen, prüfen, online stellen und zurückholen. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import readline from 'node:readline';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {NAME, gezaehltSeit, wach, L, merk, sofort, zufall, Hinweis, kurz, VERGEBEN, HINTEN, ENDUNG, SERVER, voll, vorn, app, db} from './lager.js';
import {docker, still, netz, anschliessen, warte} from './docker.js';
import {tor} from './tor.js';
import {nachziehen, lage as sperre} from './heimnetz.js';
import {fuerApp} from './zert.js';
import {folge, vergiss, protokolliere} from './mitschrift.js';
import * as valv from './valv.js';
import {nacheinander, platz, uebergelaufen, vorbereiten, NAME as BAUKASTEN} from './baukasten.js';
import {WEBSITE, APP, APP_HOECHSTENS, STUFEN, BAU, BAU_NODE, grenze, inWorten, maschine, KERNE} from './grenzen.js';
import {sammeln, abgelegt} from './messen.js';
import {fotos, fotoVon, fotoWeg} from './foto.js';
const QUELLEN = '/daten/quellen', EINGANG = '/daten/eingang', HOECHSTENS = 1e9, BEHALTEN = 8;
const netzVon = a => 'gnista-app-' + a.kern, bildVon = f => 'smedja/' + f.p + ':' + f.id;
export const finde = id => { const a = app(id); if (!a) throw new Hinweis('Dieses Projekt gibt es nicht mehr.'); return a; };
export const fassung = id => { const f = L.fassungen.find(x => x.id === id); if (!f) throw new Hinweis('Diese Fassung gibt es nicht mehr.'); return f; };
/* Jede Fassung hat je App eine eigene Nummer. Ältere ohne Nummer bekommen sie der Reihe nach */
const nummern = kern => { const l = L.fassungen.filter(f => f.p === kern).sort((x, y) => x.wann - y.wann), a = L.apps.find(x => x.kern === kern); if (!a) return; for (const f of l) if (!f.nummer) f.nummer = a.zaehler = Math.max(a.zaehler || 0, ...l.map(x => x.nummer || 0)) + 1; };
const nameVon = f => 'Fassung ' + f.nummer + (/^(Erste|Neue) Fassung$/.test(f.text) ? '' : ': ' + f.text) + (f.aus ? ', nochmal gebaut aus ' + f.aus : '');
const von = a => L.fassungen.filter(f => f.p === a.kern && f.stand !== 'weg').sort((x, y) => y.wann - x.wann);

/* Hochladen: jede Datei einzeln, erst in einen Eingang, dann als Ganzes übernommen */
const eingang = new Map();
export function auftrag(){ const id = zufall(12); fs.mkdirSync(path.join(EINGANG, id), {recursive:true}); eingang.set(id, {bytes:0, wann:Date.now()}); return id; }
const ordnerVon = id => { if (!eingang.has(id)) throw new Hinweis('Das Hochladen ist abgelaufen. Wähl den Ordner nochmal aus.'); return path.join(EINGANG, id); };
export async function datei(id, name, strom){
  const o = ordnerVon(id), e = eingang.get(id), t = String(name).split(/[\\/]/).filter(Boolean); if (!t.length || t.some(x => x === '..' || x === '.' || x.includes('\0'))) throw new Hinweis('Mit diesem Dateinamen kann ' + NAME.smedja + ' nichts anfangen.');
  const ziel = path.join(o, ...t); fs.mkdirSync(path.dirname(ziel), {recursive:true}); e.wann = Date.now();
  await pipeline(strom, new Transform({transform(d, _, w){ e.bytes += d.length; w(e.bytes > HOECHSTENS ? new Hinweis('Der Ordner ist zu groß, höchstens 1 GB.') : null, d); }}), fs.createWriteStream(ziel));
}
export function eingangPutzen(alles){ if (alles) fs.rmSync(EINGANG, {recursive:true, force:true}); for (const [k, v] of eingang) if (Date.now() - v.wann > 36e5){ eingang.delete(k); fs.rmSync(path.join(EINGANG, k), {recursive:true, force:true}); } }

/* Was ist das für ein Ordner? */
const gibt = (o, n) => fs.existsSync(path.join(o, n));
const caddyfile = spa => ':3000 {\n root * /srv\n encode gzip\n' + (spa ? ' try_files {path} {path}.html {path}/index.html /index.html\n' : ' try_files {path} {path}.html {path}/index.html\n') + ' file_server\n handle_errors {\n  @e file /{err.status_code}.html\n  handle @e {\n   rewrite * /{err.status_code}.html\n   file_server\n  }\n  handle {\n   respond "Diese Seite gibt es nicht." 404\n  }\n }\n}\n';
function erkenne(o){
  if (gibt(o, 'Dockerfile')) return {art:'eigen', wort:'Eigene Bauanleitung gefunden'};
  if (gibt(o, 'package.json')){
    let p; try { p = JSON.parse(fs.readFileSync(path.join(o, 'package.json'), 'utf8').replace(/^\uFEFF/, '')); } catch { throw new Hinweis('Die Datei „package.json“ ist kaputt und lässt sich nicht lesen.'); }
    const s = p.scripts || {}, d = {...p.dependencies, ...p.devDependencies}, start = s.start && !/\b(vite|react-scripts|ng serve|astro (dev|preview)|parcel|serve)\b/.test(s.start) ? 'start' : null, haupt = !start && [typeof p.main === 'string' ? p.main : '', 'server.js'].find(x => x && /\.(c|m)?js$/.test(x) && gibt(o, x) && !s.build);
    const pm = gibt(o, 'pnpm-lock.yaml') ? 'pnpm' : gibt(o, 'yarn.lock') ? 'yarn' : 'npm';
    if (!start && !haupt && !s.build){ if (gibt(o, 'index.html')) return {art:'seite', wort:'Fertige Website gefunden'}; throw new Hinweis('In „package.json“ steht nicht, wie die App startet. Es fehlt ein Eintrag „start“ oder „build“.'); }
    return {art:start || haupt ? 'app' : 'gebaut', pm, bauen:!!s.build, haupt, d, wort:start || haupt ? 'App mit Node gefunden' : 'Website gefunden, die erst gebaut werden muss'};
  }
  if (gibt(o, 'index.html')) return {art:'seite', wort:'Fertige Website gefunden'};
  for (const u of ['dist', 'build', 'public', 'out']) if (gibt(o, u + '/index.html')) return {art:'seite', aus:u, wort:'Fertige Website im Ordner „' + u + '“ gefunden'};
  const h = fs.readdirSync(o).filter(x => /\.html?$/i.test(x)); if (h.length === 1) return {art:'seite', start:h[0], wort:'Eine Seite gefunden: „' + h[0] + '“'};
  throw new Hinweis('Damit kann ' + NAME.smedja + ' noch nichts anfangen. Der Ordner braucht eine „index.html“ oder eine „package.json“.');
}
function anleitung(o, e, stempel){
  if (e.art === 'eigen') return null;
  if (e.art === 'seite') return 'FROM caddy:2-alpine\nRUN cp /usr/bin/caddy /caddy\nCOPY --from=smedja Seite /etc/Seite\nCOPY ' + JSON.stringify([(e.aus || '.') + '/', '/srv/']) + '\n' + (e.start ? 'COPY ' + JSON.stringify([e.start, '/srv/index.html']) + '\n' : '') + 'RUN find /srv -mindepth 1 -name ".*" ! -name ".well-known" -prune -exec rm -rf {} +; chmod -R a+rX /srv\nUSER 1000\nCMD ["/caddy","run","--config","/etc/Seite","--adapter","caddyfile"]\n';
  const lock = gibt(o, 'package-lock.json') || gibt(o, 'npm-shrinkwrap.json'), geheim = '--mount=type=secret,id=umgebung,uid=1000,mode=0400 ', knoten = 'export NODE_OPTIONS=--max-old-space-size=' + BAU_NODE + '; ', mit = b => knoten + 'set -a; . /run/secrets/umgebung; set +a; ' + b;
  const holen = {npm:lock ? 'npm ci --no-audit --no-fund || npm install --no-audit --no-fund' : 'npm install --no-audit --no-fund', pnpm:'pnpm install --frozen-lockfile || pnpm install', yarn:'yarn install'}[e.pm];
  let t = 'FROM node:24-slim' + (e.art === 'gebaut' ? ' AS bau' : '') + '\n' + (e.pm === 'pnpm' ? 'RUN npm i -g pnpm\n' : e.pm === 'yarn' ? 'RUN corepack enable || npm i -g yarn\n' : '') + 'RUN mkdir -p /app && chown node:node /app\nUSER node\nWORKDIR /app\nENV NEXT_TELEMETRY_DISABLED=1 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=1\nCOPY --chown=node:node . .\nRUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 ' + knoten + holen + '\n';
  if (e.bauen) t += 'ARG STEMPEL=' + stempel + '\nRUN ' + geheim + mit((e.pm === 'npm' ? 'npm run' : e.pm) + ' build') + '\n';
  if (e.art === 'app') return t + 'ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 HOSTNAME=0.0.0.0\nCMD ' + JSON.stringify(e.haupt ? ['node', e.haupt] : ['npm', 'start', '--silent']) + '\n';
  return t + 'RUN for d in dist build out public _site; do i=$(find $d -maxdepth 3 -name index.html 2>/dev/null | head -1); if [ -n "$i" ]; then cp -r "$(dirname "$i")" /tmp/fertig; exit 0; fi; done; echo "SMEDJA: Nach dem Bauen gibt es keine index.html"; exit 1\nFROM caddy:2-alpine\nRUN cp /usr/bin/caddy /caddy\nCOPY --from=smedja Seite /etc/Seite\nCOPY --from=bau /tmp/fertig/ /srv/\nRUN chmod -R a+rX /srv\nUSER 1000\nCMD ["/caddy","run","--config","/etc/Seite","--adapter","caddyfile"]\n';
}

const umgebung = a => { const d = db(a.id), m = new Map(d && d.verbunden ? valv.umgebung(d) : []); for (const [k, v] of a.vars) m.set(k, v); return [...m]; };
export const geheimnisse = a => { const d = db(a.id), eig = new Set(a.vars.map(v => v[0])); return [...(d && d.verbunden ? valv.umgebung(d).filter(v => !/^(VITE_|NEXT_PUBLIC_)/.test(v[0]) && !eig.has(v[0])).map(([k, v]) => [k, v, true]) : []), ...a.vars.map(([k, v]) => [k, v, false])]; };

export async function neu({name, eingang:ein, db:mitDb}){
  name = String(name || '').trim().slice(0, 60); const id = kurz(name); if (!id) throw new Hinweis('Ein Name fehlt noch.'); if (app(id) || VERGEBEN.includes(id)) throw new Hinweis('Den Namen gibt es schon. Nimm einen anderen.');
  const o = ordnerVon(ein); erkenne(schaelen(o));
  if (mitDb) await verbinden({id, name}, true);
  if (app(id)) throw new Hinweis('Den Namen gibt es schon. Nimm einen anderen.');
  const a = {id, kern:id + '-' + crypto.randomBytes(3).toString('hex'), name, satz:'Von deinem Computer', form:L.apps.length % 5, wann:Date.now(), vars:[], stunden:{}}; L.apps.push(a); await tor(); return starte(a, 'Erste Fassung', ein);
}
/* Beim Verbinden legt Ole die Datenbank an, wenn es sie noch nicht gibt */
export async function verbinden(a, an){ let d = db(a.id); if (an && !d) d = await valv.anlegen(a.name, true); if (!d) return; d.verbunden = an; sofort(); const x = app(a.id); if (x) await neuStarten(x); }
/* Oft steckt alles in einem einzigen Unterordner */
function schaelen(o){ for (let i = 0; i < 3; i++){ const l = fs.readdirSync(o).filter(x => !/^(\.|__MACOSX)/.test(x)); if (l.length === 1 && fs.statSync(path.join(o, l[0])).isDirectory() && !['dist', 'build', 'public', 'out'].includes(l[0])) o = path.join(o, l[0]); else break; } return o; }

/* Code einfügen: eine Datei der laufenden Fassung austauschen, alles andere bleibt */
const TEXT = /\.(html?|css|m?js|cjs|jsx|tsx?|json|md|txt|svg|xml|vue|svelte|astro|php|py|ya?ml|toml|webmanifest)$/i;
function textdateien(o){ const l = []; const geh = (d, t) => { if (l.length >= 500 || t > 8) return; for (const x of fs.readdirSync(path.join(o, d), {withFileTypes:true})){ if (/^(\.|node_modules$)/.test(x.name)) continue; const n = d ? d + '/' + x.name : x.name; if (x.isDirectory()) geh(n, t + 1); else if (x.isFile() && TEXT.test(x.name) && l.length < 500) l.push(n); } }; geh('', 0); return l.sort((x, y) => x.split('/').length - y.split('/').length || x.localeCompare(y)); }
const vorlage = a => { const f = von(a).find(x => x.stand === 'online') || von(a).find(x => x.stand !== 'laeuft'); if (!f || !fs.existsSync(path.join(QUELLEN, a.kern, f.id))) throw new Hinweis('Der Ordner zu dieser App ist nicht mehr da. Lade ihn einmal neu hoch.'); return f; };
export function dateien(a){ const o = path.join(QUELLEN, a.kern, vorlage(a).id), l = textdateien(o); let e = {}; try { e = erkenne(o); } catch {} const html = l.filter(x => /\.html?$/i.test(x)), haupt = e.start || (e.aus ? e.aus + '/index.html' : ''); return {dateien:l, haupt:[haupt, ...(e.art === 'app' ? [e.haupt || ''] : e.art === 'gebaut' ? l.filter(x => /^(src|app|pages)\/(App|page|index)\./.test(x)) : []), 'index.html', html[0], l[0]].find(x => l.includes(x)) || ''}; }
export function einfuegen(a, name, inhalt, text, putzt){
  const f = vorlage(a), o = path.join(QUELLEN, a.kern, f.id); inhalt = String(inhalt ?? '').replace(/^\uFEFF/, ''); if (!textdateien(o).includes(name)) throw new Hinweis('Diese Datei gibt es in der App nicht.');
  const zaun = /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(inhalt); if (zaun) inhalt = zaun[1] + '\n'; if (!inhalt.trim()) throw new Hinweis('Füg zuerst den neuen Code ein.');
  if (/\.html?$/i.test(name) && !/<[a-z!]/i.test(inhalt)) throw new Hinweis('Das sieht nicht nach einer Seite aus. Kopier den ganzen Code, vom Anfang bis zum Ende.');
  if (fs.readFileSync(path.join(o, name), 'utf8') === inhalt) throw new Hinweis('Das ist genau der Code, der schon da ist.');
  return starte(a, text, null, f, {name, inhalt, putzt});
}
export function starte(a, text, ein, quelle, neu){
  if (von(a).some(f => f.stand === 'laeuft')) throw new Hinweis('Es wird gerade schon eine Fassung gebaut.');
  const f = {id:'f' + L.nr++, p:a.kern, text:String(text || '').trim().slice(0, 140) || 'Neue Fassung', wann:Date.now(), stand:'laeuft', prozent:0, dauer:0, zeilen:[]}, q = path.join(QUELLEN, a.kern, f.id);
  if (ein){ const o = schaelen(ordnerVon(ein)); erkenne(o); fs.mkdirSync(path.dirname(q), {recursive:true}); fs.renameSync(o, q); eingang.delete(ein); fs.rmSync(path.join(EINGANG, ein), {recursive:true, force:true}); }
  else { if (!quelle || !fs.existsSync(path.join(QUELLEN, a.kern, quelle.id))) throw new Hinweis('Der Ordner zu dieser Fassung ist nicht mehr da. Lade ihn neu hoch.'); fs.cpSync(path.join(QUELLEN, a.kern, quelle.id), q, {recursive:true}); if (neu) try { fs.writeFileSync(path.join(q, neu.name), neu.inhalt); erkenne(q); } catch (e){ fs.rmSync(q, {recursive:true, force:true}); throw e; } }
  if (neu?.putzt) f.putzt = true;
  L.fassungen.unshift(f); if (quelle && !neu) f.aus = quelle.nummer; nummern(a.kern); sofort(); baue(a, f, q).catch(e => console.error(e)); return f;
}
const bauten = new Map(), reihe = new Map();
/* Pro App immer nur ein Wechsel gleichzeitig */
const einzeln = (a, tun) => { const x = (reihe.get(a.kern) || Promise.resolve()).then(tun); reihe.set(a.kern, x.catch(() => {})); return x; };
const sag = (f, text, art) => { f.zeilen.push([Math.max(0, Math.round((Date.now() - (f.los || f.wann))/1000)), String(text).slice(0, 400), art || '']); if (f.zeilen.length > 60) f.zeilen.splice(8, 1); merk(); };
async function baue(a, f, q){
  const ab = {aus:false, k:null}, hier = '/daten/bau/' + f.id; bauten.set(f.id, ab); const roh = [];
  try {
    const e = erkenne(q); f.prozent = 10; sag(f, 'Ordner angekommen'); sag(f, e.wort); f.art = e.art; if (bauten.size > 1) sag(f, 'Wartet, bis der Bau davor fertig ist');
    fs.mkdirSync(hier + '/smedja', {recursive:true}); fs.writeFileSync(hier + '/smedja/Seite', caddyfile(e.art === 'gebaut' && !/^(astro|next|@11ty)/.test(Object.keys(e.d || {}).find(k => /^(astro|next|@11ty)/.test(k)) || '')));
    const u = umgebung(a); fs.writeFileSync(hier + '/umgebung', u.map(([k, v]) => k + "='" + String(v).replace(/'/g, "'\\''") + "'\n").join('') || '\n', {mode:0o600});
    const t = anleitung(q, e, crypto.createHash('sha256').update(JSON.stringify(u)).digest('hex').slice(0, 12)); if (t) fs.writeFileSync(hier + '/Dockerfile', t);
    if (e.art !== 'eigen') fs.writeFileSync(q + '/.dockerignore', 'node_modules\n**/node_modules\n.git\n.next\n.dockerignore\n');
    const args = ['buildx', 'build', '--builder', BAUKASTEN, '--load', '--progress=plain', '--provenance=false', '-t', bildVon(f), '--label', 'gnista=1', '-f', t ? hier + '/Dockerfile' : q + '/Dockerfile', '--build-context', 'smedja=' + hier + '/smedja', ...(t ? ['--secret', 'id=umgebung,src=' + hier + '/umgebung'] : []), q];
    let gesagt = new Set(), ganz = 1; const einmal = (k, w, p) => { if (!gesagt.has(k)){ gesagt.add(k); sag(f, w); f.prozent = Math.max(f.prozent, p); } };
    await nacheinander(f, ab, () => sag(f, 'Wartet, bis genug Arbeitsspeicher frei ist'), async () => { const bauen = () => new Promise((gut, schlecht) => {
      f.los = Date.now(); f.prozent = 20; merk();
      const k = spawn('docker', args, {stdio:['ignore', 'pipe', 'pipe']}); ab.k = k; const uhr = setTimeout(() => { sag(f, 'Nach 30 Minuten abgebrochen', 'fehler'); ab.zulang = true; k.kill('SIGKILL'); }, 1800000);
      const lies = s => readline.createInterface({input:s}).on('line', z => {
        if (KNAPP.test(z)) ab.knapp = true;
        const m = /^#\d+ \[(?:\S+ )?\s*(\d+)\/(\d+)\]/.exec(z); if (m){ ganz = Math.max(ganz, Number(m[2])); f.prozent = Math.max(f.prozent, Math.round(20 + 44*Number(m[1])/(ganz + 1))); }
        if (/(npm (ci|install)|pnpm install|yarn install)/.test(z) && m) einmal('pakete', 'Pakete werden geladen', 28); else if (/ build$/.test(z) && m) einmal('bau', 'Bauen beginnt', 42);
        const x = /^(?:#\d+ )?ERROR: (.+)$/.exec(z); if (x && !/did not complete successfully/.test(x[1])) roh.push(x[1]);
        const w = /^#\d+ [\d.]+ (.+)$/.exec(z); if (w){ roh.push(w[1].replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')); if (roh.length > 200) roh.shift(); const n = /added (\d+) packages/.exec(w[1]); if (n) einmal('n', 'Pakete geladen, ' + n[1] + ' Stück', 38); } });
      lies(k.stdout); lies(k.stderr); k.on('error', schlecht); k.on('close', c => { clearTimeout(uhr); c ? schlecht(new Error('bau')) : gut(); }); });
      /* Kam nur das fertige Ergebnis nicht in Docker an, hilft ein zweiter Versuch. Er dauert kaum, weil schon alles gebaut ist */
      try { await bauen(); } catch (x){ if (ab.aus || ab.zulang || !roh.some(z => /lease does not exist|failed to copy to tar/.test(z))) throw x; roh.length = 0; sag(f, 'Übernehmen ging nicht, zweiter Versuch'); await bauen(); } });
    if (ab.aus) return; f.prozent = 66; sag(f, 'Fertig gebaut, Prüfung beginnt'); f.bild = true;
    await einzeln(a, async () => {
      const zeit = await hochfahren(a, f, e.art === 'eigen'); if (ab.aus || a.geloescht){ await still(['rm', '-f', f.behaelter]); return; } f.prozent = 90; sag(f, 'Startseite antwortet, ' + zeit + ' ms');
      f.dauer = Math.max(1, Math.round((Date.now() - (f.los || f.wann))/1000)); await umschalten(a, f); sag(f, 'Neue Fassung bekommt die Besucher'); sag(f, 'Fertig'); f.prozent = 100; if (f.putzt) alteWeg1(a); await putzen(a); });
  } catch (e){
    if (ab.aus) return; f.stand = 'fehler'; f.dauer = Math.max(1, Math.round((Date.now() - (f.los || f.wann))/1000));
    if (e.message === 'bau'){ const l = roh.map(z => z.replaceAll('/app/', '')).filter(z => z.trim() && !/^\s+at |^\s*[\[\]{}]+,?$|^Node\.js v|^\s*requireStack/.test(z) && !/npm (notice|warn)|A complete log of this run/i.test(z)); f.grund = ab.zulang ? 'Das Bauen hat länger als 30 Minuten gedauert und wurde beendet.' : ab.knapp || await uebergelaufen() ? 'Zum Bauen hat der Arbeitsspeicher nicht gereicht. Ein Bau bekommt höchstens ' + inWorten(BAU) + ', damit deine anderen Apps weiterlaufen.' : grund(l); for (const z of l.slice(-10)) sag(f, z, 'fehler'); } else { f.grund = e.knapp ? 'Auf der Maschine war 15 Minuten lang zu wenig Arbeitsspeicher frei. Halte eine App an, die du gerade nicht brauchst, und versuch es dann nochmal.' : e instanceof Hinweis ? e.message : 'Beim Starten ging etwas schief.'; if (!e.knapp && !(e instanceof Hinweis)) sag(f, e.message, 'fehler'); }
    sag(f, von(a).some(x => x.stand === 'online') ? 'Abgebrochen, die alte Fassung bleibt online' : 'Abgebrochen'); console.error('Bau', a.id, e.message);
  } finally { bauten.delete(f.id); fs.rmSync(hier, {recursive:true, force:true}); sofort(); fotos().catch(e => console.error('Bild', e.message)); }
}
/* So klingt es, wenn beim Bauen der Speicher ausgeht */
const KNAPP = /exit code: 137\b|heap out of memory|signal: killed|cannot allocate memory|^#\d+ [\d.]+ Killed$/i;
function grund(l){
  const t = l.join('\n'); let m;
  if ((m = /(?:Cannot find module|Could not resolve|Can't resolve|Failed to resolve import) ['"]([^'"\n]+)['"]/.exec(t))) return 'Beim Bauen fehlte „' + m[1] + '“. Leg es in den Code und versuch es nochmal.';
  if (/SMEDJA: Nach dem Bauen/.test(t)) return 'Beim Bauen kam keine Startseite heraus. Es fehlt eine „index.html“.';
  if (/(ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|failed to fetch (anonymous|oauth) token|failed to resolve source metadata|no such host|i\/o timeout)/.test(t)) return NAME.smedja + ' kam nicht ins Internet, um Bausteine zu laden. Prüf deine Verbindung und versuch es nochmal.';
  if ((m = /npm (?:error|ERR!) (?:404|notarget)[^\n]*?['"]?((?:@[\w.-]+\/)?[\w.-]+@[^\s'"]+)/.exec(t))) return 'Das Paket „' + m[1] + '“ gibt es nicht. Prüf die „package.json“.';
  return 'Beim Bauen ist etwas schiefgegangen. Was genau, steht unten in der Mitschrift.';
}
/* Wie viel Speicher eine App bekommt: fertige Websites wenig, Apps die Vorgabe oder was man eingestellt hat */
const SEITE = ['seite', 'gebaut'];
const artVon = f => { if (!f.art) try { f.art = erkenne(path.join(QUELLEN, f.p, f.id)).art; } catch { f.art = 'app'; } return f.art; };
const erlaubt = (a, f) => SEITE.includes(artVon(f)) ? WEBSITE : Math.min(a.mb || APP, APP_HOECHSTENS);
/* Startet eine Fassung neben der alten und wartet, bis sie antwortet */
async function hochfahren(a, f, eigen){
  await netz(netzVon(a)); await vernetzen(a); await nachziehen(); const b = 'smedja-' + a.kern + '-' + f.id + '-' + crypto.randomBytes(2).toString('hex'), u = umgebung(a);
  await docker(['run', '-d', '--name', b, '--label', 'gnista=1', '--label', 'smedja.app=' + a.kern, '--network', netzVon(a), ...grenze(erlaubt(a, f)), '--cpus', String(KERNE), '--pids-limit', '512', '--security-opt', 'no-new-privileges', ...(eigen ? [] : ['--cap-drop', 'ALL']), '--log-opt', 'max-size=5m', '--log-opt', 'max-file=2', '-e', 'PORT=3000', ...fuerApp(), ...u.flatMap(([k, v]) => ['-e', k + '=' + v]), bildVon(f)]);
  f.behaelter = b; f.eigen = !!eigen; const ports = [...new Set([f.port, 3000, 8080, 80, 5000, 8000, 4173, 5173].filter(Boolean))];
  try { return await warte(async () => {
    const z = await docker(['inspect', b, '-f', '{{.State.Running}}']); if (z !== 'true') throw Object.assign(new Error('gestorben'), {tot:true, knapp:await still(['inspect', b, '-f', '{{.State.OOMKilled}}']) === 'true'});
    for (const p of ports){ const t = Date.now(), r = await docker(['exec', 'gnista-tor', 'wget', '-S', '-T', '5', '-O', '/dev/null', 'http://' + b + ':' + p + '/'], {ms:8000}).then(() => 'gut', e => e.message); if (r === 'gut' || /HTTP\/1\.[01] [1-4]\d\d/.test(r)){ f.port = p; const dauer = Math.max(1, Date.now() - t); await docker(['update', '--restart', 'unless-stopped', b]); return dauer; } if (/HTTP\/1\.[01] 5\d\d/.test(r)) f.fuenf = true; }
    return null; }, 60000, 'keine Antwort');
  } catch (e){
    const l = (await docker(['logs', '--tail', '12', b]).catch(() => '')) || ''; const err = await new Promise(g => { const k = spawn('docker', ['logs', '--tail', '12', b], {stdio:['ignore', 'ignore', 'pipe']}); let t = ''; k.stderr.on('data', d => t += d); k.on('close', () => g(t)); k.on('error', () => g('')); });
    for (const z of (l + '\n' + err).split('\n').filter(x => x.trim()).slice(-10)) sag(f, z.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''), 'fehler'); await still(['rm', '-f', b]); delete f.behaelter;
    throw new Hinweis(e.knapp ? 'Der App hat der Arbeitsspeicher nicht gereicht, sie bekommt höchstens ' + inWorten(erlaubt(a, f)) + '.' + (SEITE.includes(artVon(f)) || erlaubt(a, f) >= APP_HOECHSTENS ? '' : ' Unter „Einstellungen“ kannst du ihr mehr geben.') : e.tot ? 'Die App ist gleich nach dem Start wieder ausgegangen. Warum, steht unten in der Mitschrift.' : f.fuenf ? 'Die App startet, meldet auf der Startseite aber einen Fehler. Unten in der Mitschrift steht mehr.' : 'Die App ist gebaut, antwortet aber nicht. Sie muss auf den Port hören, den ' + NAME.smedja + ' ihr in „PORT“ nennt.');
  }
}
async function umschalten(a, f){
  const alt = L.fassungen.find(x => x.p === a.kern && x.stand === 'online' && x !== f), altB = alt?.behaelter, eigenAlt = f.altB; const still0 = a.aus; if (alt) alt.stand = 'frueher'; f.stand = 'online'; delete a.aus; delete a.veraltet;
  try { await tor(); } catch (e){ if (alt) alt.stand = 'online'; f.stand = 'frueher'; if (still0) a.aus = true; await still(['rm', '-f', f.behaelter]); throw e; }
  sofort(); folge(a.kern, f.behaelter); for (const b of [altB, eigenAlt]) if (b && b !== f.behaelter) await still(['rm', '-f', b]); if (alt) delete alt.behaelter; delete f.altB;
  const ruhte = a.umzugAus && a.umzug === f.id; delete a.umzug; delete a.umzugAus; if (ruhte) ausschalten(a, true).catch(e => console.error('Umzug', a.id, e.message));
}
/* Neu starten mit frischen Geheimnissen, ohne dass Besucher etwas merken */
export const neuStarten = a => einzeln(a, () => { if (a.aus){ a.veraltet = true; sofort(); return; } return neuStarten1(a); });
/* App anhalten und wieder starten. Angehalten bleibt sie es auch nach einem Neustart der Maschine. Haben sich inzwischen Geheimnisse geändert, bekommt sie die beim Starten */
export const ausschalten = (a, weg) => einzeln(a, async () => {
  const f = L.fassungen.find(x => x.p === a.kern && x.stand === 'online'); if (!f) throw new Hinweis('Hier ist noch nichts online.'); if (!!a.aus === weg) return;
  if (weg){ if (von(a).some(x => x.stand === 'laeuft')) throw new Hinweis('Hier wird gerade gebaut. Warte kurz oder halte erst den Bau an.'); a.aus = true; sofort(); try { await tor(); } catch (e){ delete a.aus; sofort(); throw e; } vergiss(a.kern); await still(['stop', '-t', '10', f.behaelter]); return; }
  if (a.veraltet || await still(['start', f.behaelter]) === null){ await neuStarten1(a, 'Die App kam nicht hoch und bleibt angehalten. Warum, steht in der Mitschrift der Fassung, die online ist.'); return; }
  try { await antwortet(f); } catch { await still(['stop', '-t', '5', f.behaelter]); throw new Hinweis('Die App kam nicht hoch und bleibt angehalten. Stell sie einmal neu online.'); }
  delete a.aus; sofort(); await tor(); folge(a.kern, f.behaelter);
});
/* Nach einem Umzug: dieselbe Fassung mit den neuen Adressen bauen. Sie behält ihre Nummer */
export function umbauen(a){
  const f = L.fassungen.find(x => x.id === a.umzug), q = f && path.join(QUELLEN, a.kern, f.id); if (!f || f.stand === 'weg'){ delete a.umzug; delete a.umzugAus; sofort(); throw new Hinweis('Diese Fassung von „' + a.name + '“ gibt es nicht mehr. Stell eine andere online.'); }
  if (von(a).some(x => x.stand === 'laeuft')) throw new Hinweis('Hier wird gerade schon gebaut.'); if (!fs.existsSync(q)) throw new Hinweis('Der Ordner von „' + a.name + '“ ist nicht mehr da. Lade ihn einmal neu hoch.');
  Object.assign(f, {stand:'laeuft', prozent:0, zeilen:[], los:Date.now()}); delete f.grund; delete f.putzt; delete f.foto; delete f.fotoMal; sofort(); baue(a, f, q).catch(e => console.error(e));
}
const antwortet = f => warte(async () => { if (await docker(['inspect', f.behaelter, '-f', '{{.State.Running}}']) !== 'true') throw Object.assign(new Error('gestorben'), {tot:true}); const r = await docker(['exec', 'gnista-tor', 'wget', '-S', '-T', '5', '-O', '/dev/null', 'http://' + f.behaelter + ':' + f.port + '/'], {ms:8000}).then(() => 'gut', e => e.message); return r === 'gut' || /HTTP\/1\.[01] \d\d\d/.test(r); }, 60000, 'keine Antwort');
/* Mehr oder weniger Speicher geht im laufenden Betrieb */
export const speicherVon = (a, n) => einzeln(a, async () => {
  n = Number(n); if (!STUFEN.includes(n)) throw new Hinweis('Diese Größe gibt es hier nicht.'); const f = L.fassungen.find(x => x.p === a.kern && x.stand === 'online'), jetzt = (speicher.apps[a.id] || 0)/1048576;
  if (f && !SEITE.includes(artVon(f))){ if (!a.aus && jetzt > n*.9) throw new Hinweis('So wenig geht gerade nicht, die App braucht schon ' + Math.round(jetzt) + ' MB.'); await docker(['update', ...grenze(n), f.behaelter]); }
  a.mb = n; sofort();
});
async function neuStarten1(a, sonst){ const f = L.fassungen.find(x => x.p === a.kern && x.stand === 'online'); if (!f) return; const alt = f.behaelter; try { await hochfahren(a, f, f.eigen); } catch (e){ f.behaelter = alt; throw new Hinweis(sonst || 'Gespeichert. Die App kam damit aber nicht hoch, deshalb läuft sie noch mit den alten Werten weiter.'); } f.altB = alt; await umschalten(a, f); }
export async function zurueckholen(f){
  const a = L.apps.find(x => x.kern === f.p && !x.geloescht); if (!a) throw new Hinweis('Dieses Projekt gibt es nicht mehr.'); if (f.stand !== 'frueher') throw new Hinweis('Diese Fassung ist nicht zum Zurückholen da.');
  if (await still(['image', 'inspect', bildVon(f), '-f', 'x']) === null) return starte(a, f.text, null, f);
  return einzeln(a, async () => { if (f.stand !== 'frueher') throw new Hinweis('Diese Fassung ist nicht zum Zurückholen da.'); await hochfahren(a, f, f.eigen); await umschalten(a, f); return f; });
}
export async function anhalten(f){ const b = bauten.get(f.id); if (!b) throw new Hinweis('Hier wird gerade nichts gebaut.'); b.aus = true; b.k?.kill(); if (L.apps.some(a => a.umzug === f.id)){ f.stand = 'fehler'; f.grund = 'Wartet nach dem Umzug auf den Neubau.'; sofort(); return; } L.fassungen = L.fassungen.filter(x => x !== f); sofort(); fs.rmSync(path.join(QUELLEN, f.p, f.id), {recursive:true, force:true}); }
/* Eine einzelne Fassung löschen: einen Tag lang lässt es sich zurücknehmen, dann räumt aufraeumen() sie weg */
export async function fassungWeg(f){ const a = L.apps.find(x => x.kern === f.p && !x.geloescht); if (!a) throw new Hinweis('Dieses Projekt gibt es nicht mehr.');
  return einzeln(a, async () => { if (f.stand === 'online') throw new Hinweis('Diese Fassung ist gerade online. Hol erst eine andere zurück, dann kannst du sie löschen.'); if (f.stand !== 'frueher' && f.stand !== 'fehler') throw new Hinweis('Diese Fassung lässt sich gerade nicht löschen.'); beiseite(f); sofort(); }); }
const beiseite = f => { f.vorher = f.stand; f.stand = 'weg'; f.wegSeit = Date.now(); return f.id; };
const alteWeg1 = a => { const l = von(a).some(f => f.stand === 'online') ? von(a).filter(f => f.stand === 'frueher' || f.stand === 'fehler').map(beiseite) : []; sofort(); return l; };
/* Alle alten Fassungen auf einmal, was online ist bleibt */
export const alteWeg = a => einzeln(a, async () => alteWeg1(a));
export const alteWieder = (a, ids) => { for (const f of L.fassungen) if (f.p === a.kern && f.stand === 'weg' && (!ids || ids.includes(f.id))) fassungWieder(f); };
export function fassungWieder(f){ if (f.stand !== 'weg') throw new Hinweis('Diese Fassung ist schon wieder da.'); f.stand = f.vorher; delete f.vorher; delete f.wegSeit; sofort(); }
export const nochmal = f => { const a = L.apps.find(x => x.kern === f.p && !x.geloescht); if (!a) throw new Hinweis('Dieses Projekt gibt es nicht mehr.'); return starte(a, f.text, null, f); };
async function putzen(a){ const l = von(a).filter(f => f.stand !== 'online' && f.stand !== 'laeuft'); for (const f of l.slice(BEHALTEN)){ await still(['rmi', bildVon(f)]); fs.rmSync(path.join(QUELLEN, a.kern, f.id), {recursive:true, force:true}); fotoWeg(a.kern, f.id); L.fassungen = L.fassungen.filter(x => x !== f); } /* Aufräumen, während Docker schon das nächste Ergebnis übernimmt, macht dieses kaputt. Darum räumt erst der letzte Bau auf */
  if (bauten.size < 2) await still(['image', 'prune', '-f', '--filter', 'label=gnista=1']); }

export async function geheimnis(a, name, wert){ name = String(name || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_').replace(/^(?=\d)/, '_'); if (!name) throw new Hinweis('Der Name fehlt noch.'); if (['PATH', 'PORT', 'HOME', 'NODE_OPTIONS', 'LD_PRELOAD'].includes(name)) throw new Hinweis('Diesen Namen braucht ' + NAME.smedja + ' selbst. Nimm einen anderen.'); a.vars = a.vars.filter(v => v[0] !== name); if (wert !== null) a.vars.push([name, String(wert ?? '')]); sofort(); await neuStarten(a); }

/* Adressen */
export async function adresseNeu(name, id){ const a = finde(id), E = '.' + ENDUNG; name = String(name || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[:/].*$/, ''); if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(name)) throw new Hinweis('Das ist noch keine Adresse, z. B. hofladen' + E); if (!name.includes('.')) name += E; if (!name.endsWith(E)) throw new Hinweis(SERVER ? 'Hier gehen nur Adressen mit ' + E + ' am Ende.' : 'Adressen im Internet kommen später, wenn dein Server da ist. Hier gehen nur Adressen mit ' + E + ' am Ende.'); const v = vorn(name); if (/(^|\.)daten$/.test(v) || VERGEBEN.includes(v) || L.adressen.some(x => x.name === name) || app(v)) throw new Hinweis('Die Adresse gibt es hier schon.'); L.adressen.unshift({name, p:a.kern}); sofort(); await tor(); return {name}; }
export async function adresseWeg(name){ L.adressen = L.adressen.filter(x => x.name !== name); sofort(); await tor(); }

/* Löschen: einen Tag lang lässt es sich zurückholen */
export async function loeschen(a){ for (const f of von(a)) if (f.stand === 'laeuft') await anhalten(f); a.geloescht = Date.now(); sofort(); await tor(); vergiss(a.kern); for (const f of von(a)) if (f.behaelter) await still(['stop', '-t', '5', f.behaelter]); }
export async function wiederDa(id){ const a = [...L.apps].reverse().find(x => x.id === id && x.geloescht); if (!a) throw new Hinweis('Das ist schon endgültig weg.'); if (app(id)) throw new Hinweis('Es gibt inzwischen ein neues mit diesem Namen.'); const f = von(a).find(x => x.stand === 'online'); if (f && !a.aus) await docker(['start', f.behaelter]); delete a.geloescht; sofort(); await tor(); if (f && !a.aus) folge(a.kern, f.behaelter); }
export async function aufraeumen(){ let getrennt = false; eingangPutzen(); for (const f of L.fassungen.filter(x => x.stand === 'weg' && Date.now() - x.wegSeit > 864e5)){ await still(['rmi', bildVon(f)]); fs.rmSync(path.join(QUELLEN, f.p, f.id), {recursive:true, force:true}); fotoWeg(f.p, f.id); L.fassungen = L.fassungen.filter(x => x !== f); merk(); } for (const a of L.apps.filter(x => x.geloescht && Date.now() - x.geloescht > 864e5)){ for (const f of von(a)){ if (f.behaelter) await still(['rm', '-f', f.behaelter]); await still(['rmi', '-f', bildVon(f)]); } if (await still(['network', 'disconnect', '-f', netzVon(a), 'gnista-tor']) !== null) getrennt = true; for (const n of inNetz(await still(['network', 'inspect', netzVon(a), '-f', INHALT]))) await still(['network', 'disconnect', '-f', netzVon(a), n]); await still(['network', 'rm', netzVon(a)]); fs.rmSync(path.join(QUELLEN, a.kern), {recursive:true, force:true}); fotoWeg(a.kern); L.fassungen = L.fassungen.filter(f => f.p !== a.kern); L.adressen = L.adressen.filter(x => x.p !== a.kern); L.apps = L.apps.filter(x => x !== a); merk(); } if (getrennt) await torNeu(); }

/* Jede App hat ihr eigenes Netz. Darin sieht sie das Tor und, nur wenn verbunden, ihre Datenbank. */
const verkabelt = new Map(), INHALT = '{{range .Containers}}{{.Name}} {{end}}', inNetz = t => (t || '').split(' ').filter(n => n === 'gnista-db' || /^valv-.*-db$/.test(n));
/* Docker Desktop merkt sich beim Start des Tors eine feste innere Adresse, aus irgendeinem seiner Netze. Verlässt das Tor genau dieses Netz, sind alle Seiten tot. Darum nach jedem Verlassen einmal neu starten, das dauert rund 3 Sekunden */
const torNeu = () => SERVER ? null : still(['restart', '-t', '5', 'gnista-tor']);
async function vernetzen(a){
  /* Die App kennt ihre Datenbank immer als gnista-db, egal auf welchem Server sie wohnt. So muss nach einem Umzug nichts neu gebaut werden */
  const d = db(a.id), an = d && d.verbunden, wer = an ? valv.dbHost(d) : '', soll = [an ? d.id : '-', await still(['inspect', 'gnista-tor', '-f', '{{.Id}}']), wer && await still(['inspect', wer, '-f', '{{.Id}}'])].join('/'); if (verkabelt.get(a.kern) === soll) return;
  /* Das Tor bleibt im Netz, wenn es schon drin ist, siehe torNeu. Unter dieser Adresse findet die App ihre Datenbank, sie steht deshalb von Anfang an bereit, auch ohne Datenbank */
  const adr = voll(a.id + '.daten'), drin = JSON.parse(await still(['inspect', 'gnista-tor', '-f', '{{json .NetworkSettings.Networks}}']) || '{}')[netzVon(a)];
  if (!drin || (an && !(drin.Aliases || []).includes(adr))) { await anschliessen(netzVon(a), 'gnista-tor', [adr]); if (drin) await torNeu(); }
  for (const n of inNetz(await still(['network', 'inspect', netzVon(a), '-f', INHALT]))) await still(['network', 'disconnect', '-f', netzVon(a), n]);
  if (an) await anschliessen(netzVon(a), wer, wer === 'gnista-db' ? [] : ['gnista-db']); verkabelt.set(a.kern, soll);
}
export async function wecken(){
  for (const a of L.apps) nummern(a.kern);
  eingangPutzen(true); fs.rmSync('/daten/bau', {recursive:true, force:true});
  for (const f of L.fassungen) if (f.stand === 'laeuft'){ f.stand = 'fehler'; f.grund = NAME.smedja + ' wurde beim Bauen beendet. Versuch es nochmal.'; f.dauer ||= 1; sag(f, 'Unterbrochen', 'fehler'); }
  await anhaengen(); vorbereiten();
}
/* Alle Apps wieder ans Tor hängen und starten, was laufen soll */
export async function anhaengen(){
  for (const a of L.apps) if (!a.geloescht){ const f = von(a).find(x => x.stand === 'online'); try { await netz(netzVon(a)); await vernetzen(a); if (f && !a.aus){ await still(['update', ...grenze(erlaubt(a, f)), '--cpus', String(KERNE), f.behaelter]); if (await still(['start', f.behaelter]) === null) await neuStarten(a); else folge(a.kern, f.behaelter); } } catch (e){ console.error('Wecken', a.id, e.message); } }
  sofort();
}
/* Einmal in der Minute ein Punkt, eine halbe Stunde lang: wie viel Prozent des Arbeitsspeichers belegt sind */
const belegt = []; let belegtSeit = 0;
let speicher = {ganz:0, frei:0, apps:{}, cpus:{}}, knappSeit = (Date.now()/1000).toFixed(3);
export async function messen(){ wach();
  const apps = {}, cpus = {}; for (const [n, m] of await sammeln()){ const a = L.apps.find(y => L.fassungen.some(f => f.p === y.kern && f.behaelter === n)); if (a){ apps[a.id] = m.ram; cpus[a.id] = m.cpu; } }
  speicher = {...maschine(), apps, cpus}; if (speicher.ganz && Date.now() - belegtSeit > 59000){ belegtSeit = Date.now(); belegt.push(Math.round((1 - speicher.frei/speicher.ganz)*100)); if (belegt.length > 30) belegt.shift(); }
  /* Hat Docker eine App beendet, weil sie zu viel wollte? Sie startet von selbst neu, aber im Verlauf soll es stehen */
  const bis = (Date.now()/1000).toFixed(3), weg = await still(['events', '--since', knappSeit, '--until', bis, '--filter', 'type=container', '--filter', 'event=oom', '--format', '{{.Actor.Attributes.name}}']); if (weg !== null) knappSeit = bis;
  for (const n of new Set((weg || '').split('\n').filter(Boolean))){ const f = L.fassungen.find(x => x.behaelter === n), a = f && f.stand === 'online' && L.apps.find(x => x.kern === f.p && !x.geloescht); if (a) protokolliere(a.kern, 'fehler', 'Der App hat der Arbeitsspeicher nicht gereicht, sie bekommt höchstens ' + inWorten(erlaubt(a, f)) + '. Sie wurde neu gestartet.'); }
  for (const a of L.apps) if (!a.geloescht && !a.aus){ const f = L.fassungen.find(x => x.p === a.kern && x.stand === 'online'); if (f?.behaelter) folge(a.kern, f.behaelter); }
}
const erlaubtHier = a => { const f = L.fassungen.find(f => f.p === a.kern && f.stand === 'online'); return f ? erlaubt(a, f) : 0; };
export function stand(){
  const an = new Map(L.apps.filter(a => !a.geloescht).map(a => [a.kern, a.id]));
  return {bereit:valv.bereitschaft, gezaehlt:gezaehltSeit(), wach:wach(), speicher:{ganz:speicher.ganz, frei:speicher.frei, reihe:belegt}, stufen:STUFEN, hinten:HINTEN, sperre:sperre.text,
    projekte:[...an.keys()].map(k => { const a = L.apps.find(x => x.kern === k), d = db(a.id); return {id:a.id, name:a.name, satz:a.satz, form:a.form, stunden:a.stunden, ram:speicher.apps[a.id] || 0, cpu:speicher.cpus[a.id] || 0, kerne:KERNE, abgelegt:abgelegt.get(L.fassungen.find(f => f.p === k && f.stand === 'online')?.behaelter) ?? null, darf:erlaubtHier(a), aus:!!a.aus, heim:a.heim || [], mb:Math.min(a.mb || APP, APP_HOECHSTENS), app:!SEITE.includes(artVon(L.fassungen.find(f => f.p === k && f.stand === 'online') || L.fassungen.find(f => f.p === k) || {art:'seite'})), db:!!(d && d.verbunden), geloescht:L.fassungen.filter(f => f.p === k && f.stand === 'weg').length, vars:geheimnisse(a).map(([k, , f]) => [k, f])}; }),
    staende:L.fassungen.filter(f => an.has(f.p) && f.stand !== 'weg').map(f => ({id:f.id, p:an.get(f.p), text:nameVon(f), nummer:f.nummer, wann:f.wann, stand:f.stand, prozent:f.prozent, dauer:f.dauer, grund:f.grund, foto:fotoVon(f), zeilen:f.zeilen, los:f.los, wartet:f.stand === 'laeuft' ? platz(f) : null})),
    adressen:[...L.adressen.filter(x => an.has(x.p)).map(x => ({name:x.name, p:an.get(x.p)})), ...[...an.values()].map(id => ({name:voll(id), p:id, fest:true}))]};
}
