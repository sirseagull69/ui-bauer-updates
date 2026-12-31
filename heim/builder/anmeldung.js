// Anmeldung mit einem Passwort. Gespeichert werden nur Prüfwerte: vom Passwort (scrypt) und von den Sitzungen (SHA-256).
const path = require('path'), { randomBytes, scrypt, timingSafeEqual, createHash } = require('crypto'), { schreiben, lesen } = require('./ablage');
const TAG = 864e5, SITZUNG = 30 * TAG, GERAET = 365 * TAG, FREI = 5, WARTEN = 60e3, HOECHSTENS = 15 * 60e3;
const sha = t => createHash('sha256').update(String(t)).digest('hex');
const N = 2 ** 15, rechne = (p, salz) => new Promise((ja, nein) => scrypt(String(p).normalize('NFKC'), salz, 64, { N, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => e ? nein(e) : ja(k)));
const geraetName = ua => { ua = String(ua || ''); const g = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows-PC' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Unbekanntes Gerät', b = /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ''; return g + (b ? ', ' + b : ''); };

async function passwortSetzen(ordner, p) {
  if (String(p).length < 10) throw Object.assign(new Error('Das Passwort braucht mindestens 10 Zeichen.'), { klar: true });
  const salz = randomBytes(16); schreiben(path.join(ordner, 'passwort.json'), JSON.stringify({ salz: salz.toString('hex'), wert: (await rechne(p, salz)).toString('hex') }));
  schreiben(path.join(ordner, 'sitzungen.json'), JSON.stringify({ sitzungen: [], geraete: [] })); // neues Passwort: alle Geräte melden sich neu an
}

function createAnmeldung(ordner, { jetzt = Date.now, weg = () => {} } = {}) {
  const PW = path.join(ordner, 'passwort.json'), SI = path.join(ordner, 'sitzungen.json'), fehl = new Map(); let gemerkt = 0;
  const laden = () => { const x = lesen(SI) || {}, t = jetzt(); return { sitzungen: (x.sitzungen || []).filter(s => s.bis > t), geraete: (x.geraete || []).filter(g => g.bis > t) }; };
  let st = laden(); const ablegen = () => { gemerkt = jetzt(); schreiben(SI, JSON.stringify(st)); };
  const gleich = (a, b) => { a = Buffer.from(a); b = Buffer.from(b); return a.length === b.length && timingSafeEqual(a, b); };
  // Bekannte Geräte zählen für sich, unbekannte nach ihrer Adresse: Wer rät, sperrt damit nie die anderen aus
  const wer = (geraet, ip) => { const h = geraet && sha(geraet), g = h && st.geraete.find(x => gleich(x.h, h)); return g ? 'g:' + g.h : 'ip:' + ip; };
  let rechnet = 0;
  async function anmelden({ passwort, geraet, ip, ua }) {
    const k = wer(geraet, ip), t = jetzt(), f = fehl.get(k) || { n: 0, bis: 0, t };
    if (f.bis > t) return { warten: Math.ceil((f.bis - t) / 1000) };
    const p = lesen(PW); if (!p) return { error: 'Es ist noch kein Passwort festgelegt. Auf dem Server: ./heim.sh passwort' };
    if (rechnet >= 4) return { error: 'Gerade sind zu viele Anmeldungen unterwegs. Versuch es gleich noch mal.' };
    // Der Versuch zählt schon vor dem Rechnen, sonst gingen viele gleichzeitige als einer durch
    f.n++; f.t = t; if (f.n >= FREI) f.bis = t + Math.min(HOECHSTENS, WARTEN * 2 ** (f.n - FREI)); fehl.delete(k); fehl.set(k, f); if (fehl.size > 5000) fehl.delete(fehl.keys().next().value);
    let ok = false; rechnet++; try { ok = gleich(await rechne(String(passwort || '').slice(0, 500), Buffer.from(p.salz, 'hex')), Buffer.from(p.wert, 'hex')); } finally { rechnet--; }
    if (!ok) return f.bis > t ? { error: 'Das Passwort stimmt nicht.', warten: Math.ceil((f.bis - t) / 1000) } : { error: 'Das Passwort stimmt nicht.' };
    fehl.delete(k); st = laden(); const token = randomBytes(32).toString('base64url'), neuG = k.startsWith('g:') ? geraet : randomBytes(32).toString('base64url');
    if (neuG !== geraet) st.geraete.push({ h: sha(neuG), bis: t + GERAET }); st.geraete = st.geraete.slice(-50);
    st.sitzungen.push({ h: sha(token), id: randomBytes(6).toString('hex'), name: geraetName(ua), seit: t, zuletzt: t, bis: t + SITZUNG }); st.sitzungen = st.sitzungen.slice(-30); ablegen();
    return { token, geraet: neuG };
  }
  const pruefen = token => { if (!token) return null; const h = sha(token), t = jetzt(), s = st.sitzungen.find(x => gleich(x.h, h)); if (!s || s.bis <= t) return null; s.zuletzt = t; if (t - gemerkt > 5 * 60e3) ablegen(); return s; };
  const abmelden = id => { const n = st.sitzungen.length; st.sitzungen = st.sitzungen.filter(s => s.id !== id); if (st.sitzungen.length !== n) { ablegen(); weg(id); } };
  return { anmelden, pruefen, abmelden, lebt: id => st.sitzungen.some(s => s.id === id && s.bis > jetzt()), geraete: id => st.sitzungen.map(s => ({ id: s.id, name: s.name, seit: s.seit, zuletzt: s.zuletzt, bis: s.bis, dieses: s.id === id })).sort((a, b) => b.zuletzt - a.zuletzt), SITZUNG, GERAET };
}
module.exports = { createAnmeldung, passwortSetzen, geraetName };
