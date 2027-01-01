/* Apps und Bauten kommen nicht ins Heimnetz und nicht an die Maschine selbst, außer an das Tor und an das, was einer App ausdrücklich erlaubt ist. Nur auf dem Server. */
import {spawn} from 'node:child_process';
import {L, Hinweis, sofort, SERVER, SERVER_ADRESSE, PORT} from './lager.js';
import {still} from './docker.js';
const IP = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/, istIp = t => IP.test(t) && t.split('.').every(x => Number(x) < 256);
export const BAUNETZ = 'gnista-bau';
/* Das Heimnetz: aus der .env oder das /24 um die Adresse des Servers. Dazu immer Tailscale */
const NETZE = (process.env.HEIMNETZ || '').split(/[\s,]+/).filter(Boolean); for (const n of NETZE) if (!/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(n)) throw new Error('HEIMNETZ in .env muss so aussehen wie 192.168.2.0/24, nicht ' + n);
if (SERVER && !NETZE.length && istIp(SERVER_ADRESSE)) NETZE.push(SERVER_ADRESSE.replace(/\.\d+$/, '.0/24')); if (SERVER) NETZE.push('100.64.0.0/10');
export const lage = {an:!SERVER, text:SERVER ? 'Die Sperre zum Heimnetz wird gerade eingerichtet.' : ''};
export function regeln(teile){
  const t = ['*filter', ':GNISTA-WEITER - [0:0]', ':GNISTA-HIER - [0:0]'], W = x => t.push('-A GNISTA-WEITER ' + x), H = x => t.push('-A GNISTA-HIER ' + x);
  /* Antworten auf Anfragen von außen gehen immer durch */
  for (const x of [W, H]) x('-m conntrack --ctstate ESTABLISHED,RELATED -j RETURN');
  for (const {netz, erlaubt} of teile){
    if (SERVER_ADRESSE && istIp(SERVER_ADRESSE)) for (const p of new Set([PORT, 443])) W(`-s ${netz} -p tcp -m conntrack --ctorigdst ${SERVER_ADRESSE} --ctorigdstport ${p} -j RETURN`);
    for (const e of erlaubt){ const [ip, port] = e.split(':'); if (port) for (const p of ['tcp', 'udp']) W(`-s ${netz} -p ${p} -m conntrack --ctorigdst ${ip} --ctorigdstport ${port} -j RETURN`); else W(`-s ${netz} -m conntrack --ctorigdst ${ip} -j RETURN`); }
    /* Verglichen wird das ursprüngliche Ziel, sonst rutscht durch, was Docker selbst umleitet */
    for (const n of NETZE) W(`-s ${netz} -m conntrack --ctorigdst ${n} -j DROP`);
    H(`-s ${netz} -j DROP`);
  }
  return t.concat('COMMIT', '').join('\n');
}
const helfer = ein => new Promise((gut, schlecht) => { const k = spawn('docker', ['run', '--rm', '-i', '--network', 'host', '--cap-drop', 'ALL', '--cap-add', 'NET_ADMIN', '--cap-add', 'NET_RAW', '--label', 'gnista=1', '--memory', '64m', 'smedja-valv/leitung', 'sh', '-c', 'iptables -n -L DOCKER-USER >/dev/null && iptables-restore -w 10 --noflush && { iptables -w 10 -C DOCKER-USER -j GNISTA-WEITER 2>/dev/null || iptables -w 10 -I DOCKER-USER -j GNISTA-WEITER; } && { iptables -w 10 -C INPUT -j GNISTA-HIER 2>/dev/null || iptables -w 10 -I INPUT -j GNISTA-HIER; }'], {stdio:['pipe', 'ignore', 'pipe']}); let e = ''; k.stderr.on('data', d => e += d); k.on('error', schlecht); k.on('close', c => c ? schlecht(new Error(e.trim().slice(-600) || 'Ende mit ' + c)) : gut()); k.stdin.on('error', () => {}); k.stdin.end(ein); });
let laeuft = Promise.resolve(), zuletzt = '', wann = 0;
/* Zieht die Sperre nach. Hat sich nichts geändert, reicht einmal in zehn Minuten, falls jemand die Regeln der Maschine neu geladen hat */
export const nachziehen = (jetzt = false) => !SERVER ? Promise.resolve() : laeuft = laeuft.catch(() => {}).then(async () => {
  const teile = []; for (const [name, erlaubt] of [[BAUNETZ, []], ...L.apps.map(a => ['gnista-app-' + a.kern, a.heim || []])]) for (const netz of (await still(['network', 'inspect', name, '-f', '{{range .IPAM.Config}}{{.Subnet}} {{end}}']) || '').split(' ')) if (/^[\d.]+\/\d+$/.test(netz)) teile.push({netz, erlaubt});
  const r = regeln(teile); if (r === zuletzt && !jetzt && Date.now() - wann < 600000) return;
  try { await helfer(r); zuletzt = r; wann = Date.now(); Object.assign(lage, {an:true, text:''}); } catch (e){ console.error('Heimnetz-Sperre', e.message); zuletzt = ''; Object.assign(lage, {an:false, text:'Die Sperre zum Heimnetz ist gerade nicht aktiv. Deine Apps könnten Geräte bei dir zu Hause erreichen.'}); }
});
/* Eine Ausnahme für eine App: ein Gerät, auf Wunsch nur eine Nummer dahinter */
export async function erlauben(a, ziel, an){
  if (!SERVER) throw new Hinweis('Das gibt es nur auf dem Server.'); ziel = String(ziel || '').trim(); const m = /^([\d.]+)(?::(\d{1,5}))?$/.exec(ziel);
  if (!m || !istIp(m[1]) || (m[2] && !(Number(m[2]) > 0 && Number(m[2]) < 65536))) throw new Hinweis('Das ist noch keine Adresse, z. B. 192.168.2.10 oder 192.168.2.10:8080');
  a.heim = (a.heim || []).filter(x => x !== ziel); if (an) a.heim.push(ziel); if (a.heim.length > 20) throw new Hinweis('Mehr als 20 gehen nicht.'); sofort(); await nachziehen(true); if (!lage.an) throw new Hinweis(lage.text);
  /* Schon offene Verbindungen überleben die Sperre. Ein Neustart der App beendet sie */
  const f = !an && L.fassungen.find(x => x.p === a.kern && x.stand === 'online'); if (f?.behaelter && !a.aus) { await still(['restart', '-t', '5', f.behaelter]); for (let i = 0; i < 20 && await still(['exec', 'gnista-tor', 'nc', '-z', '-w', '1', f.behaelter, String(f.port)]) === null; i++) await new Promise(g => setTimeout(g, 500)); }
}
