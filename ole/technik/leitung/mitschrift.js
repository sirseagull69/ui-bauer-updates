/* Der Verlauf: was die Apps schreiben und was ausgeliefert wird. Nur im Speicher, die letzten 600 Zeilen. */
import {spawn} from 'node:child_process';
import readline from 'node:readline';
export const zeilen = []; let nr = Date.now();
export function protokolliere(kern, art, text, wann = Date.now()){ text = String(text).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim().slice(0, 600); if (!text) return; zeilen.push({nr:++nr, wann, p:kern, art, text}); if (zeilen.length > 600) zeilen.splice(0, zeilen.length - 600); }
const laufend = new Map(), zuletzt = new Map();
export function folge(kern, behaelter){
  const alt = laufend.get(kern); if (alt && alt.b === behaelter) return; if (alt){ alt.aus = true; alt.k.kill(); }
  const k = spawn('docker', ['logs', '-f', '-t', ...(zuletzt.has(behaelter) ? ['--since', zuletzt.get(behaelter)] : ['--tail', '60']), behaelter], {stdio:['ignore', 'pipe', 'pipe']}), h = {b:behaelter, k}; laufend.set(kern, h);
  const an = (s, err) => readline.createInterface({input:s}).on('line', z => {
    const i = z.indexOf(' '), t = z.slice(i + 1), w = z.slice(0, i); if (w === zuletzt.get(behaelter)) return; zuletzt.set(behaelter, w); if (/^\{"level":"(info|debug|warn)","ts"/.test(t)) return;
    protokolliere(kern, /\b(error|exception|fatal|fehler)\b/i.test(t) ? 'fehler' : /\b(warn|warning|warnung)\b/i.test(t) ? 'warnung' : '', t, Date.parse(w) || Date.now()); });
  an(k.stdout); an(k.stderr); k.on('error', () => {});
  k.on('close', () => { if (laufend.get(kern) === h) laufend.delete(kern); });
}
export const vergiss = kern => { const h = laufend.get(kern); if (h){ laufend.delete(kern); h.k.kill(); } };
