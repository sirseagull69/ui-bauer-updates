/* Der Baukasten: ein eigener, begrenzter Platz zum Bauen. Es baut immer nur eine Fassung, die anderen warten in einer Reihe. */
import fs from 'node:fs';
import crypto from 'node:crypto';
import {L, sofort, SERVER} from './lager.js';
import {docker, still, netz} from './docker.js';
import {BAUNETZ, nachziehen} from './heimnetz.js';
import {BAU, BAU_DAZU, BAU_FREI, BAU_PLATTE, BAU_BILD, maschine} from './grenzen.js';
export const NAME = 'smedja'; const KASTEN = 'buildx_buildkit_smedja0', REGELN = '/daten/buildx/regeln.toml', WARTET_HOECHSTENS = 9e5;
/* Legt den Baukasten an oder stellt ihn um, wenn sich eine Grenze geändert hat. Was er sich vom letzten Bauen gemerkt hat, bleibt */
async function richten(){
  const regeln = '[worker.oci]\n  gc = true\n  reservedSpace = "1GB"\n  maxUsedSpace = "' + BAU_PLATTE + 'MB"\n  minFreeSpace = "5%"\n', soll = crypto.createHash('sha256').update(JSON.stringify([BAU, BAU_DAZU, BAU_BILD, regeln, ...(SERVER ? [BAUNETZ] : [])])).digest('hex').slice(0, 16);
  if (L.baukasten === soll && await still(['buildx', 'inspect', NAME]) !== null) return;
  fs.mkdirSync('/daten/buildx', {recursive:true}); fs.writeFileSync(REGELN, regeln);
  await still(['buildx', 'rm', '--keep-state', '--force', NAME]); await still(['rm', '-f', KASTEN]);
  if (SERVER){ await netz(BAUNETZ); await nachziehen(true); }
  await docker(['buildx', 'create', '--name', NAME, '--driver', 'docker-container', '--driver-opt', 'image=' + BAU_BILD, '--driver-opt', 'memory=' + BAU + 'm', '--driver-opt', 'memory-swap=' + (BAU + BAU_DAZU) + 'm', '--driver-opt', 'default-load=true', '--driver-opt', 'restart-policy=no', ...(SERVER ? ['--driver-opt', 'network=' + BAUNETZ] : []), '--buildkitd-config', REGELN]);
  L.baukasten = soll; sofort();
}
/* Lädt den Baustein dafür vorab, damit das erste Bauen nicht darauf wartet. Danach geht der Baukasten wieder aus und braucht nichts */
export async function vorbereiten(){ try { await richten(); if (await still(['image', 'inspect', BAU_BILD, '-f', 'x']) === null) await docker(['pull', '-q', BAU_BILD], {ms:1200000}); } catch (e){ console.error('Baukasten', e.message); } if (!reihe.length) await aus(); }
const aus = () => still(['stop', '-t', '10', KASTEN]);
/* Ging dem Baukasten selbst der Speicher aus? */
export const uebergelaufen = async () => (await still(['inspect', KASTEN, '-f', '{{.State.OOMKilled}} {{.State.Running}}'])) === 'true false';

const reihe = []; let feierabend = null;
/* Wer vor dieser Fassung dran ist und worauf sie wartet. Fertig heißt: nichts mehr davor */
export const platz = f => { const i = reihe.findIndex(x => x.f === f); return i < 0 || reihe[i].dran ? null : {davor:i, speicher:!i && !!reihe[i].speicher}; };
/* Stellt sich hinten an, wartet, bis alle davor fertig sind und genug Speicher frei ist, und baut dann. ab.aus heißt: nicht mehr gewollt */
export async function nacheinander(f, ab, knapp, tun){
  const x = {f, dran:false, speicher:false}; reihe.push(x); clearTimeout(feierabend); let seit = 0;
  try {
    for (;;){
      if (ab.aus) return;
      if (reihe[0] === x){ if (maschine().frei >= BAU_FREI*1048576) break; if (!x.speicher){ x.speicher = true; seit = Date.now(); knapp(); } if (Date.now() - seit > WARTET_HOECHSTENS) throw Object.assign(new Error('Kein Speicher frei'), {knapp:true}); }
      await new Promise(g => setTimeout(g, x.speicher ? 1500 : 250));
    }
    x.dran = true; await richten(); if (!ab.aus) return await tun();
  } finally { reihe.splice(reihe.indexOf(x), 1); if (!reihe.length){ clearTimeout(feierabend); feierabend = setTimeout(() => { if (!reihe.length) aus(); }, 120000); feierabend.unref(); } }
}
