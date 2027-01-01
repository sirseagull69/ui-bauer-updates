/* Updates: Geholt und eingespielt werden sie von einem Dienst auf dem Server selbst (server/ole-auto.sh), weil Ole sich nicht im Laufen austauschen kann.
   Hier wird nur gelesen, was er in den Ordner /update schreibt, und ihm ein Zettel mit einem von wenigen festen Wünschen hingelegt. */
import fs from 'node:fs';
import {Hinweis, SERVER} from './lager.js';
const ORT = '/update/', DIENST = {ole:'Ole und Valv', builder:'Gnista Builder'};
const lies = n => { try { return fs.readFileSync(ORT + n, 'utf8'); } catch { return ''; } };
const ms = s => Number(s)*1000 || 0;
function teil(id){
  const t = lies(id + '.txt'); if (!t) return null; const w = {}, punkte = [];
  for (const z of t.split('\n')){ const i = z.indexOf('='); if (i < 1) continue; if (z.slice(0, i) === 'punkt') punkte.push(z.slice(i + 1)); else w[z.slice(0, i)] = z.slice(i + 1); }
  return {id, name:w.name || DIENST[id], nummer:w.nummer || '', datum:w.datum || '', geprueft:ms(w.geprueft), seit:ms(w.seit), stand:w.stand || 'unbekannt', satz:w.satz || '', neu:w.neu_nummer || w.neu_datum ? {nummer:w.neu_nummer || '', datum:w.neu_datum || '', punkte} : null, kaputt:w.kaputt || '', zurueck:w.zurueck === 'ja', vorlage:w.vorlage === 'fehlt'};
}
/* null heißt: Auf diesem Gerät gibt es den Dienst nicht, also auf dem PC oder bevor er eingerichtet ist */
export function stand(){ if (!SERVER) return null; const teile = Object.keys(DIENST).map(teil).filter(Boolean); return teile.length ? {auto:lies('auto').trim() !== 'aus', wartet:(lies('wunsch') || lies('dran')).trim(), teile} : null; }
function lege(name, text){ fs.writeFileSync(ORT + '.' + name + '.neu', text, {mode:0o600}); fs.renameSync(ORT + '.' + name + '.neu', ORT + name); }
function wunsch(text){ const s = stand(); if (!s) throw new Hinweis('Die automatischen Updates sind auf diesem Server noch nicht eingerichtet.'); if (s.wartet && s.wartet !== text) throw new Hinweis('Es läuft schon etwas. Warte kurz.'); if (!s.wartet) lege('wunsch', text); return {updates:stand()}; }
export const suchen = () => wunsch('suchen');
export function holen(id){ if (!Object.hasOwn(DIENST, id)) throw new Hinweis('Das gibt es hier nicht.'); return wunsch('holen ' + id); }
export function zurueck(id){ if (id !== 'ole' || !stand()?.teile.find(t => t.id === id)?.zurueck) throw new Hinweis('Es gibt keine vorige Version.'); return wunsch('zurueck ' + id); }
/* Die Gnista-Vorlage liegt nicht im öffentlichen Projekt. Braucht ein Update eine neue, kommt sie als Datei hier herein. Ob sie passt, prüft der Dienst */
export async function vorlage(q){
  const s = stand(); if (!s?.teile.find(t => t.id === 'ole')?.vorlage) throw new Hinweis('Gerade wird keine Vorlage gebraucht.'); if (s.wartet) throw new Hinweis('Es läuft schon etwas. Warte kurz.');
  let n = 0; const l = []; for await (const d of q){ n += d.length; if (n > 8e6) throw new Hinweis('Das ist zu groß.'); l.push(d); } const b = Buffer.concat(l); if (b[0] !== 0x1f || b[1] !== 0x8b) throw new Hinweis('Das ist nicht die Datei mit der Vorlage.');
  lege('vorlage', b); return wunsch('vorlage');
}
export function auto(an){ if (!stand()) throw new Hinweis('Die automatischen Updates sind auf diesem Server noch nicht eingerichtet.'); lege('auto', an ? 'an' : 'aus'); return {updates:stand()}; }
