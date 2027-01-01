import {spawn} from 'node:child_process';
import crypto from 'node:crypto';
import {grenze} from './grenzen.js';
import {Hinweis, SERVER} from './lager.js';
/* Docker immer mit einzelnen Angaben aufrufen, nie über eine Befehlszeile. So kann ein Name nichts anrichten. */
export function docker(args, {ein, aus, ms = 120000, geheim} = {}){
  return new Promise((gut, schlecht) => {
    const k = spawn('docker', args, {stdio:[ein ? 'pipe' : 'ignore', 'pipe', 'pipe'], env:geheim ? {...process.env, ...geheim} : process.env}); let o = '', e = '', voll = null;
    const uhr = ms && setTimeout(() => { voll = 'dauert zu lange'; k.kill('SIGKILL'); }, ms);
    if (ein){ ein.on('error', x => { voll = x.message; k.kill(); }); k.stdin.on('error', () => {}); ein.pipe(k.stdin); }
    let fertig = Promise.resolve();
    if (aus){ k.stdout.pipe(aus); fertig = new Promise((g, s) => { aus.on('finish', g); aus.on('error', s); }); } else k.stdout.on('data', d => { o += d; });
    k.stderr.on('data', d => { e = (e + d).slice(-20000); });
    k.on('error', schlecht);
    k.on('close', c => { clearTimeout(uhr); if (c || voll) return schlecht(Object.assign(new Error(voll || e.trim().slice(-1500) || 'docker ' + args[0] + ' ging nicht'), {code:c})); fertig.then(() => gut(o.trim()), schlecht); });
  });
}
export const still = (...a) => docker(...a).catch(() => null);
export async function netz(name){ if (await still(['network', 'inspect', name, '-f', '{{.Id}}']) === null) try { await docker(['network', 'create', '--label', 'gnista=1', name]); } catch (e){ throw /fully subnetted|non-overlapping|available.*address pool/i.test(e.message) ? new Hinweis('Docker hat keinen Platz mehr für ein weiteres Projekt. Lösch eins, das du nicht mehr brauchst.' + (SERVER ? ' Oder starte server/start.sh einmal mit sudo, danach passen rund 250 hinein.' : '')) : e; } }
export async function anschliessen(n, wer, namen = []){
  const args = ['network', 'connect', ...namen.flatMap(x => ['--alias', x]), n, wer];
  try { await docker(args); } catch (e){ if (!/already exists/.test(e.message)) throw e; if (namen.length){ await still(['network', 'disconnect', '-f', n, wer]); await docker(args); } }
}
/* Sorgt dafür, dass ein Dienst mit genau diesen Einstellungen läuft */
export async function sorge(name, args, bild, befehl = [], hoechstens = 0, kerne = 0){
  const neu = await sorge1(name, args, bild, befehl);
  /* Die Speichergrenze lässt sich ändern, während der Dienst läuft. Darum zählt sie nicht zu den Einstellungen, für die er neu angelegt wird */
  if (hoechstens && await still(['inspect', name, '-f', '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}}']) !== [hoechstens, hoechstens].map(n => n*1048576).join(' ')) await docker(['update', ...grenze(hoechstens), name]).catch(e => console.error('Speichergrenze', name, e.message));
  if (kerne && await still(['inspect', name, '-f', '{{.HostConfig.NanoCpus}}']) !== String(kerne*1e9)) await docker(['update', '--cpus', String(kerne), name]).catch(e => console.error('Prozessor', name, e.message));
  return neu;
}
async function sorge1(name, args, bild, befehl){
  const soll = crypto.createHash('sha256').update(JSON.stringify([args, bild, befehl])).digest('hex').slice(0, 16);
  const ist = await still(['inspect', name, '-f', '{{index .Config.Labels "gnista.soll"}} {{.State.Running}}']);
  if (ist === soll + ' true') return false;
  if (ist === soll + ' false'){ await docker(['start', name]); return true; }
  /* Erst in Ruhe anhalten, damit die Datenbank alles aufschreiben kann */
  if (ist !== null){ await still(['stop', '-t', '60', name]); await docker(['rm', '-f', name]); }
  await docker(['run', '-d', '--name', name, '--label', 'gnista=1', '--label', 'gnista.soll=' + soll, '--restart', 'unless-stopped', '--log-opt', 'max-size=10m', '--log-opt', 'max-file=2', ...args, bild, ...befehl], {ms:1200000});
  return true;
}
export const warte = async (tun, ms, wort) => { const bis = Date.now() + ms; let letzt; while (Date.now() < bis){ try { const r = await tun(); if (r) return r; } catch (e){ if (e.tot) throw e; letzt = e; } await new Promise(r => setTimeout(r, 700)); } throw new Error(wort + (letzt ? ': ' + letzt.message : '')); };
