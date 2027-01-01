/* Was jeder Behälter gerade braucht. Eine Messung für alle, Ole und Valv schauen beide hier nach */
import {still} from './docker.js';
const EINHEIT = {B:1, kB:1e3, KB:1e3, MB:1e6, GB:1e9, KiB:1024, MiB:1048576, GiB:1073741824}, zahl = t => { const x = /^([\d.]+)\s*([kKMG]?i?B)/.exec(t || ''); return x ? Number(x[1])*(EINHEIT[x[2]] || 1) : 0; };
export let messwerte = new Map();
export async function sammeln(){
  const t = await still(['stats', '--no-stream', '--format', '{{.Name}}\t{{.MemUsage}}\t{{.CPUPerc}}']); if (t === null) return messwerte;
  const neu = new Map(); for (const z of t.split('\n')){ const [n, m, c] = z.split('\t'); if (n && zahl(m)) neu.set(n, {ram:zahl(m), cpu:parseFloat(c) || 0}); }
  return messwerte = neu;
}
/* Was eine App selbst abgelegt hat. Das Nachsehen kostet Docker Zeit, darum nur alle paar Minuten */
export let abgelegt = new Map();
export async function wiegen(){ const t = await still(['ps', '-s', '--filter', 'label=smedja.app', '--format', '{{.Names}}\t{{.Size}}']); if (t !== null) abgelegt = new Map(t.split('\n').filter(Boolean).map(z => { const [n, g] = z.split('\t'); return [n, zahl(g)]; })); }
