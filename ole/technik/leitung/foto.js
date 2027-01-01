/* Bilder der fertigen Apps für Ole: nach jedem Bau einmal wie am Computer und einmal wie am Handy. Ein eigener kleiner Browser macht sie und ist danach wieder weg.
   Er geht direkt zur App, nicht über das Tor, sonst zählte es als Besuch. Klappt ein Bild nicht, läuft die App trotzdem, und es wird später noch zweimal versucht */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {L, merk} from './lager.js';
import {docker, still} from './docker.js';
import {grenze, maschine, mb} from './grenzen.js';
const ORT = '/daten/bilder', HIER = new URL('./foto/', import.meta.url).pathname, MAX = mb(process.env.SPEICHER_FOTO || '') || 768, WER = 'gnista-foto', VERSUCHE = 3;
const kennung = crypto.createHash('sha256').update(['Dockerfile', 'foto.mjs'].map(n => fs.readFileSync(HIER + n)).join()).digest('hex').slice(0, 12), BILD = WER + ':' + kennung;
const ordner = (kern, id) => path.join(ORT, kern, id || '');
export const fotoWeg = (kern, id) => fs.rmSync(ordner(kern, id), {recursive:true, force:true});
/* Steht so im Stand. Die Zahl am Ende sorgt dafür, dass der Browser ein neues Bild auch neu holt */
export const fotoVon = f => f.foto ? Object.fromEntries(['breit', 'schmal'].map(art => [art, '/api/foto?id=' + f.id + '&art=' + art + '&v=' + f.foto])) : null;
export function fotoDatei(id, art){ const f = L.fassungen.find(x => x.id === id && x.foto), d = f && ['breit', 'schmal'].includes(art) && path.join(ordner(f.p, f.id), art + '.jpg'); return d && fs.existsSync(d) ? d : null; }
/* Der Browser dafür wird einmal gebaut, beim ersten Bild. Ältere räumt es dann weg */
async function browser(){
  if (await still(['image', 'inspect', BILD, '-f', 'x']) !== null) return;
  await docker(['buildx', 'build', '--builder', 'default', '--load', '--provenance=false', '--label', 'gnista=1', '-t', BILD, HIER], {ms:1200000});
  for (const n of ((await still(['images', WER, '--format', '{{.Repository}}:{{.Tag}}'])) || '').split('\n')) if (n && n !== BILD) await still(['rmi', n]);
}
/* Was noch nie dran war, zuerst. Eine App, bei der es nicht klappt, hält die anderen so nicht auf */
const spaeter = new Map(), fehlt = () => L.fassungen.filter(f => f.stand === 'online' && f.behaelter && f.port && !f.foto && (f.fotoMal || 0) < VERSUCHE && !(spaeter.get(f.id) > Date.now()) && L.apps.some(a => a.kern === f.p && !a.geloescht && !a.aus)).sort((a, b) => (a.fotoMal || 0) - (b.fotoMal || 0))[0];
let laeuft = false, pause = 0;
/* Immer nur eines, nie neben einem Bau und nur, wenn genug Arbeitsspeicher frei ist */
export async function fotos(){
  if (laeuft) return; laeuft = true;
  try { for (let f; Date.now() > pause && (f = fehlt()) && !L.fassungen.some(x => x.stand === 'laeuft') && maschine().frei > (MAX + 300)*1048576;) await knipse(f); } finally { laeuft = false; }
}
async function knipse(f){
  /* Lässt sich der Browser nicht bauen, liegt das nicht an der App. Eine Viertelstunde später nochmal */
  try { await browser(); } catch (e){ pause = Date.now() + 900000; console.error('Bild', 'Browser', e.message.slice(-400)); return; }
  try {
    await still(['rm', '-f', WER]);
    const j = JSON.parse(await docker(['run', '--rm', '--name', WER, '--label', 'gnista=1', '--network', 'gnista-app-' + f.p, ...grenze(MAX), '--cpus', '1', '--pids-limit', '400', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--log-driver', 'none', BILD, 'node', '/foto.mjs', 'http://' + f.behaelter + ':' + f.port + '/'], {ms:90000}));
    if (!L.fassungen.includes(f)) return; const o = ordner(f.p, f.id); fs.mkdirSync(o, {recursive:true}); for (const art of ['breit', 'schmal']) fs.writeFileSync(path.join(o, art + '.jpg'), Buffer.from(j[art], 'base64')); f.foto = Date.now(); delete f.fotoMal;
  } catch (e){ f.fotoMal = (f.fotoMal || 0) + 1; spaeter.set(f.id, Date.now() + 300000*f.fotoMal); await still(['rm', '-f', WER]); console.error('Bild', f.p, e.message.slice(-400)); }
  merk();
}
