/* Läuft einzeln in einem eigenen Container, während alles andere steht. Eingepackt und ausgepackt wird nur hier drin, damit auch auf Windows alle Angaben zu den Dateien erhalten bleiben.
   Diese Datei darf lager.js nie laden, sonst schriebe sie stand.json neu. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const U = '/u', V = U + '/volumes', FELD = /^(SPEICHER_[A-Z_]+|PLATTE_[A-Z]+|KERNE|ZEITZONE)=([A-Za-z0-9.\/_+-]+)$/;
export const BAND = /^gnista-(daten|dateien|postgres|postgres-schluessel|pgs?-[a-z0-9]+(-[a-z0-9]+)*)$/;
/* Ein Fingerabdruck des Programms: Einpacken und Auspacken muss dasselbe Paket */
export function paket(){ const h = crypto.createHash('sha256'); for (const o of ['/leitung', '/oberflaeche']) for (const f of fs.readdirSync(o, {recursive:o === '/oberflaeche'}).filter(f => /\.(js|css|html|json)$/.test(f)).sort()) h.update(f + '\0').update(fs.readFileSync(path.join(o, f))); return h.digest('hex').slice(0, 16); }
const ende = t => { console.error('  ' + t); process.exit(1); };
const lies = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const gross = o => Number((spawnSync('du', ['-sb', o], {encoding:'utf8'}).stdout || '0').split('\t')[0]) || 0;
const mb = n => n < 1e9 ? Math.max(1, Math.round(n/1e6)) + ' MB' : (n/1e9).toFixed(1).replace('.', ',') + ' GB';
const schale = (b, was) => new Promise(g => { const k = spawn('bash', ['-c', 'set -euo pipefail; ' + b], {stdio:['ignore', 'pipe', 'pipe']}); let o = '', e = ''; k.stdout.on('data', d => o += d); k.stderr.on('data', d => e = (e + d).slice(-1500)); k.on('close', c => c ? ende(was + ' ' + e.trim()) : g(o.trim())); });

const TUN = {
  async packen(){
    if (!fs.existsSync(V + '/gnista-daten/umzug.json')) ende('Die Vorbereitung fehlt. Starte Ole und Valv einmal und pack dann nochmal ein.');
    const m = lies(V + '/gnista-daten/umzug.json'), l = fs.readdirSync(V).filter(n => BAND.test(n)).sort();
    if (m.paket !== paket()) ende('Das Programm hat sich zwischendurch geändert. Starte Ole und Valv einmal und pack dann nochmal ein.');
    for (const d of m.dbs) for (const b of ['gnista-pg-', 'gnista-pgs-']) if (!l.includes(b + d.kern)) ende('Der Speicherort von „' + d.name + '“ fehlt. Es wurde nichts eingepackt.');
    /* Diese Datei liegt nur dort, solange eine Datenbank läuft oder wenn sie abgestürzt ist */
    for (const n of l) if (fs.existsSync(path.join(V, n, 'postmaster.pid'))) ende('Eine Datenbank wurde nicht in Ruhe angehalten (' + n + '). Starte Ole und Valv einmal und pack dann nochmal ein.');
    const env = U + '/paket/technik/.env'; m.einstellungen = fs.existsSync(env) ? fs.readFileSync(env, 'utf8').split(/\r?\n/).filter(z => FELD.test(z)) : []; m.volumes = l; m.eingepackt = Date.now();
    fs.writeFileSync(U + '/umzug.json', JSON.stringify(m), {mode:0o600});
    const n = gross(V) + gross(U + '/sicherungen'), s = fs.statfsSync('/aus'), frei = s.bavail*s.bsize; if (frei < n*1.05) ende('Dafür ist zu wenig Platz auf der Platte. Es braucht bis zu ' + mb(n) + ', frei sind ' + mb(frei) + '.');
    const j = new Date(m.eingepackt), z = x => String(x).padStart(2, '0'), name = 'Umzug_' + j.getFullYear() + '-' + z(j.getMonth() + 1) + '-' + z(j.getDate()) + '_' + z(j.getHours()) + '-' + z(j.getMinutes()) + '.tar.gz', ziel = '/aus/' + name, halb = ziel + '.unfertig';
    const ohne = ['paket/Sicherungen', 'paket/Umzug', 'paket/technik/.env*', 'paket/technik/alter-look*', 'paket/alter-look*', 'volumes/gnista-daten/bau', 'volumes/gnista-daten/eingang', 'volumes/gnista-daten/eintritt', 'volumes/gnista-daten/buildx', 'volumes/gnista-daten/halt-*', '*.unfertig'].map(x => "--exclude='" + x + "'").join(' ');
    const summe = await schale(`umask 077; tar --xattrs --xattrs-include='*' --numeric-owner --anchored ${ohne} -C ${U} -cf - umzug.json paket sicherungen volumes | gzip -1 | tee '${halb}' | sha256sum | cut -c1-64`, 'Das Einpacken ging nicht.');
    /* Noch einmal ganz von der Platte lesen, bevor es als fertig gilt */
    if (await schale(`sha256sum '${halb}' | cut -c1-64; gzip -dc '${halb}' | tar -tf - >/dev/null`, 'Die Datei ließ sich nicht wieder lesen.') !== summe) ende('Die Datei kam nicht heil auf der Platte an. Versuch es nochmal.');
    fs.renameSync(halb, ziel); fs.writeFileSync(ziel + '.sha256', summe + '  ' + name + '\n'); console.log('  Fertig: ' + name + ', ' + mb(fs.statSync(ziel).size)); console.log('  Drin sind ' + m.dbs.length + (m.dbs.length === 1 ? ' Datenbank' : ' Datenbanken') + ' und ' + m.apps.length + (m.apps.length === 1 ? ' App.' : ' Apps.'));
  },
  /* Vor dem Auspacken: Ist die Datei heil, und passt sie zu diesem Server? Gibt aus, welche Speicherorte es braucht */
  async pruefen(){
    if (fs.existsSync('/ein.sha256') && fs.statSync('/ein.sha256').isFile()){ const soll = fs.readFileSync('/ein.sha256', 'utf8').slice(0, 64); if (await schale('sha256sum /ein.tar.gz | cut -c1-64', 'Lesen ging nicht.') !== soll) ende('Die Datei ist unterwegs kaputtgegangen. Kopier sie noch einmal vom PC.'); }
    else await schale('gzip -t /ein.tar.gz', 'Die Datei ist nicht vollständig. Kopier sie noch einmal vom PC.');
    let m; try { m = JSON.parse(await schale('tar -xzOf /ein.tar.gz --occurrence=1 umzug.json', 'Das ist keine Umzugsdatei von Ole und Valv.')); } catch { ende('Das ist keine Umzugsdatei von Ole und Valv.'); }
    if (m.art !== 1 || !Array.isArray(m.volumes) || !m.volumes.length || m.volumes.some(n => !BAND.test(n))) ende('Diese Umzugsdatei kenne ich nicht. Schick Claude diese Meldung.');
    if (m.paket !== paket()) ende('Auf dem Server liegt ein anderes Paket als auf dem PC. Nimm das Paket, das in der Umzugsdatei steckt.'); if (m.rechner !== process.arch) ende('Der Server hat eine andere Art von Prozessor als der PC. So lassen sich die Datenbanken nicht mitnehmen. Schick Claude diese Meldung.');
    for (const n of m.volumes) console.log('BAND ' + n); for (const z of m.einstellungen || []) if (FELD.test(z)) console.log('EIN ' + z);
  },
  async auspacken(){
    for (const n of fs.readdirSync(V)) if (fs.readdirSync(path.join(V, n)).length) ende('In ' + n + ' liegt schon etwas. Es wurde nichts überschrieben.');
    await schale(`tar --xattrs --xattrs-include='*' --numeric-owner -xpzf /ein.tar.gz -C ${U} volumes sicherungen`, 'Das Auspacken ging nicht.'); fs.chmodSync(U + '/sicherungen', 0o700); await schale(`chown -R 0:0 ${U}/sicherungen; chmod -R go-rwx ${U}/sicherungen`, 'Rechte setzen ging nicht.'); umstellen(V + '/gnista-daten', 'pc');
  },
  /* Einstellungen, Code und Schlüssel aus der nächtlichen Sicherung in ein leeres Ole und Valv */
  async zurueckholen(){
    if (fs.readdirSync('/daten').length) ende('Hier liegt schon etwas. Es wurde nichts überschrieben.'); const o = '/sicherungen/smedja-und-valv', l = fs.existsSync(o) ? fs.readdirSync(o).filter(x => /^\d{4}(-\d\d){2}_\d\d(-\d\d){2}$/.test(x) && fs.existsSync(path.join(o, x, 'daten.tar')) && fs.existsSync(path.join(o, x, 'stand.json'))).sort() : [];
    if (!l.length) ende('Im Ordner Sicherungen liegen keine gesicherten Einstellungen.'); const s = path.join(o, l.at(-1)); lies(s + '/stand.json');
    await schale(`tar --numeric-owner -xpf '${s}/daten.tar' -C /daten`, 'Das Auspacken ging nicht.'); fs.copyFileSync(s + '/stand.json', '/daten/stand.json'); fs.chmodSync('/daten/stand.json', 0o600); umstellen('/daten', 'sicherung', lies(s + '/info.json').wann); console.log('  Geholt: Stand vom ' + l.at(-1).replace('_', ', ').replace(/-(\d\d)-(\d\d)$/, ':$1'));
  }
};
/* Adressen bekommen die neue Endung. Die fertigen Bilder der Apps sind nicht mit umgezogen, deshalb warten sie auf den Neubau, unter derselben Fassungsnummer */
function umstellen(o, von, wann = Date.now()){
  const f = o + '/stand.json', L = lies(f), E = String(process.env.ENDUNG || '').trim().toLowerCase(), belegt = ['leitwarte', 'fotos', 'filme', 'werbeblocker'], hinweise = [];
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(E) || E === 'localhost') ende('In technik/.env fehlt die Endung für den Server.');
  if (von === 'pc') L.adressen = L.adressen.flatMap(x => { const v = x.name.endsWith('.localhost') ? x.name.slice(0, -10) : null; if (v === null) return [x]; if (belegt.includes(v)){ hinweise.push('Die Adresse „' + v + '“ gehört auf dem Server einem anderen Dienst und ist deshalb weggefallen.'); return []; } return [{...x, name:v + '.' + E}]; });
  for (const a of L.apps){ delete a.veraltet; if (!a.geloescht && belegt.includes(a.id)) hinweise.push('Die App „' + a.name + '“ heißt wie ein anderer Dienst auf dem Server. Gib ihr dort eine zweite Adresse.');
    for (const x of L.fassungen.filter(x => x.p === a.kern)){ if (x.stand === 'online'){ x.stand = 'fehler'; x.grund = 'Wartet nach dem Umzug auf den Neubau.'; if (!a.geloescht){ a.umzug = x.id; if (a.aus) a.umzugAus = true; } } delete x.behaelter; delete x.altB; delete x.bild; } delete a.aus; }
  L.umzug = {von, wann, dbs:{}, hinweise}; fs.writeFileSync(f + '.neu', JSON.stringify(L), {mode:0o600}); fs.renameSync(f + '.neu', f);
}
if (process.argv[1] === fileURLToPath(import.meta.url)){ const t = TUN[process.argv[2]]; if (!t) ende('Diesen Schritt gibt es nicht.'); await t(); }
