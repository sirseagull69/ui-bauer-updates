/* Die Tür auf dem Server: ein Passwort, für jedes Gerät eine eigene Sitzung und eine Bremse gegen Raten. Auf dem PC bleibt es beim Startsymbol. */
import fs from 'node:fs';
import crypto from 'node:crypto';
import {L, sofort, merk, zufall, Hinweis, SERVER, SCHEMA} from './lager.js';
const TAG = 864e5, RUHE = 30*TAG, HOECHSTENS = 180*TAG, SETZEN = 15*60000, KARTEN = '/daten/eintritt/', COOKIE = SERVER && SCHEMA === 'https' ? '__Host-gnista' : 'gnista';
const kurzform = t => crypto.createHash('sha256').update(String(t)).digest('hex'), gleich = (a, b) => crypto.timingSafeEqual(Buffer.from(kurzform(a)), Buffer.from(kurzform(b)));
const T = () => L.tuer ??= {hash:'', salz:'', sitzungen:[]};
export const gesetzt = () => !!T().hash;

/* scrypt braucht je Versuch 32 MB. Darum immer nur einer nach dem anderen, und stehen schon viele an, wird gleich abgelehnt */
const HART = {N:32768, r:8, p:1, maxmem:64*1048576}; let dran = Promise.resolve(), an = 0;
function rechne(p, salz){
  if (an >= 8) throw new Hinweis('Gerade versuchen es zu viele auf einmal. Warte kurz und versuch es nochmal.'); an++;
  const r = dran.then(() => new Promise((gut, schlecht) => crypto.scrypt(p.normalize('NFKC'), Buffer.from(salz, 'hex'), 32, HART, (e, h) => e ? schlecht(e) : gut(h)))); dran = r.catch(() => {}).then(() => { an--; }); return r;
}
/* Fünf Versuche sind frei, danach eine Minute warten, dann jedes Mal doppelt so lang, höchstens eine Stunde. Gezählt wird je Gerät, damit niemand den Besitzer aussperren kann */
const versuche = new Map();
const wieLang = ms => { const s = Math.ceil(ms/1000); return s < 90 ? s + ' Sekunden' : Math.ceil(s/60) + ' Minuten'; };
async function stimmt(p, wer){
  const j = Date.now(); for (const [k, v] of versuche) if (j - v.zuletzt > TAG) versuche.delete(k);
  const v = versuche.get(wer) || {n:0, bis:0, zuletzt:j}; if (v.bis > j) throw Object.assign(new Hinweis('Zu viele falsche Versuche. Warte noch ' + wieLang(v.bis - j) + '.'), {stand:429});
  if (!gesetzt()) throw new Hinweis('Es gibt noch kein Passwort.');
  /* Zählt schon vor dem Rechnen, sonst rutschen viele gleichzeitige Versuche durch */
  v.n++; v.zuletzt = j; if (v.n >= 5) v.bis = j + Math.min(3600000, 60000*2**(v.n - 5)); versuche.set(wer, v);
  let gut = false; try { gut = typeof p === 'string' && p.length <= 200 && crypto.timingSafeEqual(await rechne(p, T().salz), Buffer.from(T().hash, 'hex')); } catch (e){ if (e instanceof Hinweis){ v.n--; v.bis = 0; } throw e; }
  if (!gut) throw Object.assign(new Hinweis('Das Passwort stimmt nicht.' + (v.bis > Date.now() ? ' Warte jetzt ' + wieLang(v.bis - Date.now()) + '.' : '')), {stand:403});
  versuche.delete(wer);
}

/* Wie das Gerät in der Liste heißt */
function geraet(ua = ''){ const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser', s = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''; return b + (s ? ' auf ' + s : ''); }
const lebt = s => Date.now() - s.zuletzt < RUHE && Date.now() - s.seit < HOECHSTENS;
const cookie = (wert, sek) => COOKIE + '=' + wert + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + sek + (SCHEMA === 'https' && SERVER ? '; Secure' : '');
const token = q => (q.headers.cookie || '').split(/;\s*/).filter(c => c.startsWith(COOKIE + '=')).map(c => c.slice(COOKIE.length + 1))[0] || '';
/* Woher eine Anfrage kommt, sagt das Tor. Was der Browser selbst behauptet, überschreibt es */
export const woher = q => String(q.headers['x-forwarded-for'] || q.socket.remoteAddress || '').split(',').pop().trim();

/* Wer ist das? Auf dem PC gilt der eine Schlüssel wie bisher */
export function drin(q){
  const t = token(q); if (!t) return null; if (!SERVER) return gleich(t, L.schluessel) ? {pc:true} : null;
  const h = kurzform(t), s = T().sitzungen.find(x => x.h.includes(h)); if (!s) return null; if (!lebt(s)){ weg(s.id); return null; }
  if (Date.now() - s.zuletzt > 60000){ s.zuletzt = Date.now(); s.ort = woher(q); merk(); } return s;
}
/* Beim Öffnen der Seite gilt das Cookie wieder von vorn, sonst wäre man nach 30 Tagen draußen, obwohl man jeden Tag da ist */
export const verlaengern = q => SERVER ? cookie(token(q), RUHE/1000) : null;
function neueSitzung(q, mehr = {}){ const s = {id:zufall(9), h:[], seit:Date.now(), zuletzt:Date.now(), name:geraet(q.headers['user-agent']), ort:woher(q), ...mehr}; T().sitzungen = T().sitzungen.filter(lebt).slice(-49).concat(s); return s; }
function schluesselFuer(s){ const t = zufall(32); s.h = [...s.h.slice(-7), kurzform(t)]; sofort(); return cookie(t, RUHE/1000); }

/* Eintrittskarten: gelten einmal und nur kurz. Leer heißt: vom Startprogramm. Steht etwas drin, gehört sie zu einer Sitzung, die nur die Seite wechselt */
fs.mkdirSync(KARTEN, {recursive:true});
export function karte(s){ const k = crypto.randomBytes(24).toString('base64url'); fs.writeFileSync(KARTEN + k, s?.id || '', {mode:0o600}); return k; }
export function einlass(k, q){
  if (!/^[\w-]{20,60}$/.test(k || '')) return null; const f = KARTEN + k; let von; try { const alt = Date.now() - fs.statSync(f).mtimeMs; von = fs.readFileSync(f, 'utf8'); fs.unlinkSync(f); if (alt > 300000) return null; } catch { return null; }
  if (!SERVER) return cookie(L.schluessel, 31536000);
  if (von){ const s = T().sitzungen.find(x => x.id === von && lebt(x)); return s ? schluesselFuer(s) : null; }
  /* Vom Server selbst: Dieses Gerät darf eine Viertelstunde lang ein neues Passwort festlegen, auch wenn das alte vergessen ist */
  return schluesselFuer(neueSitzung(q, {setzen:Date.now() + SETZEN}));
}
export const darfSetzen = s => (s?.setzen || 0) > Date.now();
/* Mit einer Karte vom Server, aber noch ohne Passwort, kommt man nur bis zum Festlegen */
export const fertig = s => !!s && (s.pc || gesetzt());

export async function anmelden(p, q){ await stimmt(p, woher(q)); return schluesselFuer(neueSitzung(q)); }
export async function setzen(s, {neu, alt}, q){
  neu = String(neu ?? ''); if (neu.length < 10) throw new Hinweis('Nimm mindestens 10 Zeichen.'); if (neu.length > 200) throw new Hinweis('Das ist zu lang. Höchstens 200 Zeichen.');
  if (new Set(neu.toLowerCase()).size < 5 || /^(1234567890|qwertz|passwort|password)/i.test(neu)) throw new Hinweis('Das errät man zu leicht. Nimm zum Beispiel vier zufällige Wörter.');
  if (!darfSetzen(s)) await stimmt(alt, woher(q));
  const salz = crypto.randomBytes(16).toString('hex'), hash = (await rechne(neu, salz)).toString('hex'); Object.assign(T(), {hash, salz}); delete s.setzen;
  /* Neues Passwort heißt: alle anderen Geräte sind draußen */
  T().sitzungen = T().sitzungen.filter(x => x.id === s.id); sofort();
}
export const liste = s => T().sitzungen.filter(lebt).sort((a, b) => b.zuletzt - a.zuletzt).map(x => ({id:x.id, name:x.name, ort:x.ort, seit:x.seit, zuletzt:x.zuletzt, dieses:x.id === s.id}));
export function weg(id){ T().sitzungen = T().sitzungen.filter(x => x.id !== id); for (const [k, v] of jaworte) if (v.s === id) jaworte.delete(k); sofort(); }
export function alleWeg(){ T().sitzungen = []; jaworte.clear(); sofort(); }
export const raus = () => cookie('', 0);

/* Vor dem Löschen und vor dem Zeigen von Geheimnissen: Passwort nochmal. Es gibt dafür ein Jawort, das einmal und eine Minute lang gilt */
const jaworte = new Map();
export async function bestaetigen(s, p, q){ await stimmt(p, woher(q)); for (const [k, v] of jaworte) if (v.bis < Date.now()) jaworte.delete(k); const j = zufall(24); jaworte.set(j, {s:s.id, bis:Date.now() + 60000}); return j; }
export function jawort(s, j){ if (s.pc) return true; const v = jaworte.get(j); if (!v || v.s !== s.id || v.bis < Date.now()) return false; jaworte.delete(j); return true; }
