/* Wie viel Arbeitsspeicher jeder Teil höchstens bekommt. Alles lässt sich in technik/.env ändern, zum Beispiel SPEICHER_BAU=4g. Danach einmal neu starten. */
import fs from 'node:fs';
import os from 'node:os';
export const mb = t => { const m = /^(\d+(?:[.,]\d+)?)\s*([mg])b?$/i.exec(String(t).trim()); return m ? Math.round(Number(m[1].replace(',', '.'))*(m[2].toLowerCase() === 'g' ? 1024 : 1)) : 0; };
function aus(name, vorgabe, mindestens){ const t = (process.env[name] || '').trim(), n = t ? mb(t) : vorgabe; if (!n || n < mindestens) throw new Error(name + ' in .env muss so aussehen wie 512m oder 2g und mindestens ' + mindestens + 'm sein, nicht ' + t); return n; }
export const WEBSITE = aus('SPEICHER_WEBSITE', 128, 32), APP = aus('SPEICHER_APP', 512, 64), APP_HOECHSTENS = Math.max(APP, aus('SPEICHER_APP_HOECHSTENS', 1024, 64)), POSTGRES = aus('SPEICHER_POSTGRES', 1024, 384);
/* Ein Bau bekommt BAU an echtem Speicher und darf noch einmal so viel wie BAU_DAZU auf die Platte auslagern. Das ist langsam, aber er bricht nicht gleich ab */
export const BAU = aus('SPEICHER_BAU', 2048, 256), BAU_DAZU = aus('SPEICHER_BAU_DAZU', 2048, 1), BAU_NODE = Math.round((BAU + BAU_DAZU)*.75), BAU_FREI = aus('SPEICHER_FREI_VOR_BAU', Math.round(BAU*1.05), 1);
export const BAU_PLATTE = aus('PLATTE_BAU', 10240, 1024), BAU_BILD = (process.env.BAU_BILD || '').trim() || 'moby/buildkit:buildx-stable-1';
/* Welche Größen man für eine App wählen kann */
export const STUFEN = [...new Set([256, 512, 1024, 2048, 4096].filter(n => n < APP_HOECHSTENS).concat(APP, APP_HOECHSTENS))].sort((x, y) => x - y);
export const inWorten = n => n < 1024 ? n + ' MB' : (n/1024).toLocaleString('de-DE', {maximumFractionDigits:1}) + ' GB';
/* Beide Angaben gleich: Ein Teil darf dann nichts auslagern und kann die Maschine nicht ausbremsen */
export const grenze = n => ['--memory', n + 'm', '--memory-swap', n + 'm'];
/* Der Speicher der ganzen Maschine, auf der Docker läuft, mit allem, was sonst noch dort läuft */
export function maschine(){ const t = fs.readFileSync('/proc/meminfo', 'utf8'), z = n => Number((new RegExp('^' + n + ':\\s+(\\d+)', 'm').exec(t) || [])[1] || 0)*1024; return {ganz:z('MemTotal'), frei:z('MemAvailable')}; }

/* Der eigene kleine Server einer Datenbank. DB ist alles zusammen, DB_REST davon geht an Logins, Schnittstelle und Dateien, der Rest an Postgres */
export const DB_REST = 512, DB = aus('SPEICHER_DB', 1024, 896), DB_HOECHSTENS = Math.max(DB, aus('SPEICHER_DB_HOECHSTENS', 4096, 896)), DB_STUFEN = [...new Set([1024, 2048, 4096, 8192].filter(n => n < DB_HOECHSTENS).concat(DB, DB_HOECHSTENS))].sort((x, y) => x - y);
export const DB_PLATTE = aus('PLATTE_DB', 5120, 100), DB_FREI = aus('SPEICHER_FREI_VOR_DB', 400, 1);
/* So viele Kerne darf ein einzelnes Projekt höchstens beschäftigen, nie mehr als die Maschine hat */
export const KERNE = Math.min(os.cpus().length || 1, Math.max(.25, Number((process.env.KERNE || '1').replace(',', '.')) || 1));
