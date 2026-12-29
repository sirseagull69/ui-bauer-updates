// Nimmt Anfragen von Kontaktformularen an. Grundsatz: Was nicht ankommt, wird dem Besucher auch so gesagt.
const { createHmac, randomBytes, timingSafeEqual } = require('crypto'), { MAIL, zeile } = require('./ablage');
const STUNDE = 36e5, WARTEN = 3000;
const gleich = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && timingSafeEqual(a, b); };

// Zählt je Schlüssel in einem gleitenden Fenster, nur im Arbeitsspeicher
function zaehler(fenster, jetzt) {
  const m = new Map();
  const frisch = k => { const l = (m.get(k) || []).filter(t => jetzt() - t < fenster); if (l.length) m.set(k, l); else m.delete(k); return l; };
  return { zahl: k => frisch(k).length, dazu(k) { const l = frisch(k); l.push(jetzt()); m.set(k, l); }, putzen() { for (const k of [...m.keys()]) frisch(k); } };
}

function createKontakt({ geheim, post, jetzt = Date.now, jeIp = 5, jeSeite = 200 }) {
  const sign = (s, t, z) => createHmac('sha256', geheim).update(['marke', s, t, z].join('|')).digest('base64url');
  // Der Schlüssel für IP-Adressen entsteht bei jedem Start neu, niemand kann sie zurückrechnen
  const salz = randomBytes(32), ipKey = ip => createHmac('sha256', salz).update(ip).digest('base64url');
  const vonIp = zaehler(STUNDE, jetzt), vonSeite = zaehler(24 * STUNDE, jetzt), benutzt = new Map();
  const nein = (status, text) => ({ status, body: { ok: false, text } });
  const putzen = () => { vonIp.putzen(); vonSeite.putzen(); for (const [k, t] of benutzt) if (jetzt() - t > 2 * STUNDE) benutzt.delete(k); };
  return {
    putzen,
    marke(seite) { const t = jetzt(), z = randomBytes(9).toString('base64url'); return { marke: [t, z, sign(seite.name, t, z)].join('.'), warten: WARTEN }; },
    sende(seite, ip, d) {
      if (!seite.empfaenger) return nein(503, 'Das Formular ist noch nicht eingerichtet.');
      if (!d || typeof d !== 'object' || !Array.isArray(d.felder)) return nein(400, 'Das hat nicht geklappt.');
      const [t, z, s] = String(d.marke || '').split('.'), alt = jetzt() - Number(t);
      if (!s || !gleich(s, sign(seite.name, t, z)) || !(alt >= WARTEN) || alt > 2 * STUNDE || benutzt.has(z)) return nein(400, 'Bitte laden Sie die Seite neu und versuchen Sie es noch einmal.');
      if (d.leer) return nein(400, 'Die Anfrage sah nach Spam aus und wurde nicht verschickt.');
      const felder = d.felder.slice(0, 30).filter(f => f && typeof f === 'object').map(f => ({ label: zeile(f.label, 80) || 'Feld', art: String(f.art || ''), wert: String(f.wert == null ? '' : f.wert).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 5000) })).filter(f => f.wert);
      const alles = felder.map(f => f.wert).join('\n');
      if (alles.replace(/\s/g, '').length < 3) return nein(400, 'Bitte füllen Sie das Formular aus.');
      if ((alles.match(/https?:\/\/|www\.|\[url/gi) || []).length > 3) return nein(400, 'Bitte schicken Sie höchstens drei Links mit.');
      const k = seite.name + '|' + ipKey(ip);
      if (vonIp.zahl(k) >= jeIp) return nein(429, 'Von diesem Anschluss kamen schon mehrere Anfragen. Bitte versuchen Sie es in einer Stunde noch einmal.');
      if (vonSeite.zahl(seite.name) >= jeSeite) return nein(429, 'Das Formular ist gerade überlastet. Bitte melden Sie sich auf einem anderen Weg.');
      const mail = felder.filter(f => MAIL.test(f.wert) && f.wert.length < 160).sort((a, b) => (b.art === 'email') - (a.art === 'email'))[0];
      try { post.annehmen(seite.name, felder.map(({ label, wert }) => ({ label, wert })), mail ? mail.wert : ''); }
      catch (e) { console.error('Anfrage nicht gespeichert: ' + e.code); return nein(503, 'Das hat nicht geklappt. Bitte melden Sie sich auf einem anderen Weg.'); }
      benutzt.set(z, jetzt()); vonIp.dazu(k); vonSeite.dazu(seite.name);
      return { status: 200, body: { ok: true } };
    }
  };
}
module.exports = { createKontakt, zaehler, gleich, STUNDE };
