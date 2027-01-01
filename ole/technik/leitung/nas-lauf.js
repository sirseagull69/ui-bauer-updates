/* Läuft kurz in einem eigenen Container: verschlüsselt neue Sicherungen und legt sie aufs NAS. /von ist der Ordner Sicherungen, /nas das NAS. */
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
const BEHALTEN = 30, KERN = /^[a-z0-9-]+$/, WANN = /^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d$/, AN = process.env.NAS_SCHLUESSEL || '';
const aus = (code, text) => { console.log(JSON.stringify({fehler:text})); process.exit(code); };
if (!fs.existsSync('/nas/.smedja-nas')) aus(3, 'weg');
const ordner = (o, muster) => fs.readdirSync(o, {withFileTypes:true}).filter(x => x.isDirectory() && muster.test(x.name)).map(x => x.name).sort();
let neu = 0;
try {
  for (const kern of ordner('/von', KERN)){
    const ziel = path.join('/nas', kern), l = ordner(path.join('/von', kern), WANN); if (!l.length) continue; fs.mkdirSync(ziel, {recursive:true});
    for (const x of fs.readdirSync(ziel)) if (x.endsWith('.unfertig')) fs.rmSync(path.join(ziel, x));
    for (const wann of l){
      const fertig = path.join(ziel, wann + '.tar.age'); if (fs.existsSync(fertig)) continue;
      const t = spawn('tar', ['-cf', '-', '-C', path.join('/von', kern), wann], {stdio:['ignore', 'pipe', 'inherit']}), a = spawn('age', ['-r', AN], {stdio:['pipe', 'pipe', 'inherit']}), ende = k => new Promise((g, s) => { k.on('error', s); k.on('close', c => c ? s(new Error(k.spawnfile + ' ' + c)) : g()); });
      const beide = Promise.all([ende(t), ende(a)]); await Promise.all([pipeline(t.stdout, a.stdin), pipeline(a.stdout, fs.createWriteStream(fertig + '.unfertig', {flush:true})), beide]); fs.renameSync(fertig + '.unfertig', fertig); neu++;
    }
    /* Auf dem NAS bleiben mehr Stände als auf dem Server */
    for (const x of fs.readdirSync(ziel).filter(x => x.endsWith('.tar.age') && WANN.test(x.slice(0, -8))).sort().slice(0, -BEHALTEN)) fs.rmSync(path.join(ziel, x));
  }
} catch (e){ console.error(e); aus(1, e.code === 'ENOSPC' ? 'voll' : 'abbruch'); }
console.log(JSON.stringify({neu}));
