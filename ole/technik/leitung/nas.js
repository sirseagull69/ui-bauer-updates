/* Die zweite Kopie: legt Sicherungen verschlüsselt auf dem NAS ab. Der Server kennt nur das Schloss, nicht den Schlüssel zum Öffnen. */
import {L, merk, passierte} from './lager.js';
import {docker, still} from './docker.js';
const NAS = (process.env.NAS_ORDNER || '').trim(), SCHLOSS = (process.env.NAS_SCHLUESSEL || '').trim();
export const eingerichtet = NAS.startsWith('/') && /^age1[a-z0-9]{50,}$/.test(SCHLOSS);
const GRUND = {weg:'Das NAS ist gerade nicht erreichbar.', voll:'Auf dem NAS ist kein Platz mehr.', abbruch:'Die Kopie aufs NAS ist abgebrochen.'};
/* Läuft in einem frischen Container. So sieht er das NAS, wie es jetzt ist, auch wenn es beim Start der Leitung noch aus war */
async function lauf(){
  const [bild, von] = (await docker(['inspect', 'gnista-leitung', '-f', '{{.Config.Image}}\n{{range .Mounts}}{{if eq .Destination "/sicherungen"}}{{.Source}}{{end}}{{end}}'])).split('\n'); await still(['rm', '-f', 'gnista-nas']);
  try { await docker(['run', '--rm', '--name', 'gnista-nas', '--label', 'gnista=1', '--network', 'none', '--memory', '256m', '--memory-swap', '256m', '--mount', 'type=bind,src=' + von + ',dst=/von,readonly', '--mount', 'type=bind,src=' + NAS + ',dst=/nas', '-e', 'NAS_SCHLUESSEL=' + SCHLOSS, bild, 'node', 'nas-lauf.js'], {ms:108e5}); return ''; }
  catch (e){ await still(['rm', '-f', 'gnista-nas']); console.error('NAS', e.message); return GRUND[e.code === 3 || e.code === 125 || e.message === 'dauert zu lange' ? 'weg' : e.code === 1 && /ENOSPC/.test(e.message) ? 'voll' : 'abbruch']; }
}
/* Schaut regelmäßig nach, ob es etwas zu kopieren gibt. Ging es nicht, kommt der nächste Versuch nach einer Stunde */
export async function kopieren(neueste, jetzt){
  if (!eingerichtet || !neueste) return; const n = L.nas ??= {gut:0, versuch:0, grund:''}; if (n.stand >= neueste && !n.grund) return; if (!jetzt && n.grund && Date.now() - n.versuch < 36e5) return;
  n.versuch = Date.now(); const vorher = n.grund, grund = await lauf(); n.grund = grund;
  if (grund){ if (!vorher) passierte('', 'Kopie aufs NAS', grund + ' Der nächste Versuch kommt in einer Stunde.'); } else { n.gut = Date.now(); n.stand = neueste; if (vorher) passierte('', 'Kopie aufs NAS', 'Hat wieder geklappt'); }
  merk();
}
export const lage = () => ({an:eingerichtet, gut:L.nas?.gut || 0, grund:L.nas?.grund || ''});
