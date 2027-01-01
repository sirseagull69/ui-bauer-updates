/* Das Gedächtnis der Leitung: eine Datei, immer vollständig geschrieben, nie halb. */
import fs from 'node:fs';
import crypto from 'node:crypto';
const DATEI = '/daten/stand.json';
export const zufall = (n = 24) => crypto.randomBytes(n).toString('base64url');
const leer = () => ({nr:1, schluessel:zufall(32), admin:zufall(24), apps:[], fassungen:[], adressen:[], dbs:[], passiert:[], getan:{}});
fs.mkdirSync('/daten', {recursive:true});
export const L = fs.existsSync(DATEI) ? JSON.parse(fs.readFileSync(DATEI, 'utf8')) : leer();
let uhr = null;
export function sofort(){
  clearTimeout(uhr); uhr = null;
  const h = fs.openSync(DATEI + '.neu', 'w', 0o600);
  fs.writeSync(h, JSON.stringify(L)); fs.fsyncSync(h); fs.closeSync(h); fs.renameSync(DATEI + '.neu', DATEI);
}
export const merk = () => { if (!uhr) uhr = setTimeout(sofort, 300); };
sofort();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { sofort(); process.exit(0); });

/* Ein Fehler, den man so zeigen kann */
export class Hinweis extends Error {}
export const kurz = t => String(t).toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'-').slice(0, 40).replace(/^-+|-+$/g,'');
/* Namen, die schon jemand hat: Ole und Valv selbst und die anderen Dienste im Heimnetz */
export const NAME = {smedja:'Ole', valv:'Valv'};
/* Nur hier steht, wie das Programm heißt. Daraus entsteht auch seine Adresse. Unter früheren Namen kommt man weiter hinein. In Docker und in den Dateien heißt es innen weiter smedja, damit nichts verloren geht */
export const ORT = {smedja:kurz(NAME.smedja), valv:'valv'}, FRUEHER = ['smedja'].filter(n => n !== ORT.smedja);
/* Programme auf demselben Server, die nicht zu Ole gehören, aber unter eigenem Namen durch das Tor erreichbar sind. Sie hängen nur im Netz gnista-fremd, nicht bei den Datenbanken */
export const FREMD = {builder:'gnista-builder:8480', vorschau:'gnista-builder:8480'};
export const VERGEBEN = [...Object.keys(FREMD), ORT.smedja, 'smedja', 'valv', 'daten', 'localhost', 'leitwarte', 'fotos', 'filme', 'werbeblocker'];
export const passierte = (id, name, text) => { L.passiert.unshift([Date.now(), id, name, text]); L.passiert.length = Math.min(60, L.passiert.length); merk(); };
export const PORT = Number(process.env.PORT_AUSSEN || 80);
/* Wie die Adressen enden und womit sie anfangen. Auf dem PC localhost und http, auf dem Server zum Beispiel home.arpa. Nur hier festgelegt, alle anderen fragen hier nach */
export const ENDUNG = (process.env.ENDUNG || 'localhost').trim().toLowerCase().replace(/^\.+|\.+$/g, '');
if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(ENDUNG)) throw new Error('ENDUNG in .env ist keine gültige Endung: ' + ENDUNG);
export const SCHEMA = (process.env.SCHEMA || 'http').trim().toLowerCase();
if (!['http', 'https'].includes(SCHEMA)) throw new Error('SCHEMA in .env muss http oder https sein, nicht ' + SCHEMA);
export const SERVER = ENDUNG !== 'localhost', SERVER_ADRESSE = (process.env.SERVER_ADRESSE || '').trim();
export const HINTEN = PORT === 80 || (SCHEMA === 'https' && PORT === 443) ? '' : ':' + PORT;
/* Aus laden wird laden.home.arpa, und aus laden.home.arpa wieder laden. Gehört eine Adresse nicht hierher, kommt null zurück */
export const voll = name => name + '.' + ENDUNG, netzadresse = name => SCHEMA + '://' + voll(name) + HINTEN;
export const vorn = host => host.endsWith('.' + ENDUNG) ? host.slice(0, -ENDUNG.length - 1) : null;
export const app = id => L.apps.find(a => a.id === id && !a.geloescht);
export const db = id => L.dbs.find(d => d.id === id && !d.geloescht);
export const stunde = () => Math.floor(Date.now()/3600000);
export function zaehlen(x){ const h = stunde(); x.stunden ??= {}; x.stunden[h] = (x.stunden[h] || 0) + 1; for (const k in x.stunden) if (k < h - 191) delete x.stunden[k]; merk(); }
/* In welchen Stunden überhaupt gezählt wurde. War der PC aus, bleibt der Graph dort leer statt auf null zu fallen */
export function wach(){ const h = stunde(); L.wach ??= []; if (L.wach.at(-1) !== h){ L.wach.push(h); L.wach = L.wach.filter(x => x > h - 30); merk(); } return L.wach; }
/* Seit wann die Stunden länger als einen Tag bleiben. Davor weiß das Wochenraster nichts */
export const gezaehltSeit = () => { if (!L.gezaehltSeit){ L.gezaehltSeit = Date.now(); merk(); } return Math.min(L.gezaehltSeit, ...[...L.apps, ...L.dbs].filter(x => !x.geloescht).flatMap(x => Object.keys(x.stunden || {})).map(h => h*3600000)); };
