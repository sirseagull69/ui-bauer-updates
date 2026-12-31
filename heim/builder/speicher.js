// Auf der Maschine laufen auch Leitwarte, Ole und Valv. Hier wird gewartet, bis genug Speicher frei ist, und notfalls verständlich abgebrochen.
const fs = require('fs');
const VOLL = 'Der Server hat gerade zu wenig freien Speicher. Der Bau wurde beendet, damit Leitwarte, Ole und Valv weiterlaufen. Versuch es später noch mal.';
// In einem Container zeigt /proc/meminfo den freien Speicher der ganzen Maschine
const freiMb = () => { try { return Number(/^MemAvailable:\s+(\d+)/m.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) / 1024; } catch (e) { return Infinity; } };
function createSpeicher({ frei = freiMb, takt = 3000, hoechstens = 10 * 60e3 } = {}) {
  // Wartet, bis mb frei sind. meldung(true) heißt: Es wird gerade gewartet
  async function genug(mb, signal, meldung = () => {}) {
    const von = Date.now(); let wartet = false;
    try { while (frei() < mb) { if (signal && signal.aborted) throw { message: 'Abgebrochen.', aborted: true }; if (Date.now() - von > hoechstens) throw { message: VOLL }; if (!wartet) { wartet = true; meldung(true); } await new Promise(r => setTimeout(r, takt)); } }
    finally { if (wartet) meldung(false); }
  }
  // Rutscht der freie Speicher mitten im Bau unter die Notgrenze, endet der Bau
  const wache = (mb, voll) => { const u = setInterval(() => { if (frei() < mb) { clearInterval(u); voll(); } }, takt); return () => clearInterval(u); };
  return { genug, wache, frei };
}
module.exports = { createSpeicher, VOLL };
