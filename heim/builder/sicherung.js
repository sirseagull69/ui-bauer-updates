// Jede Nacht: Verlauf in einen Ordner, Schlüssel getrennt in einen anderen. War die Maschine nachts aus, wird beim Start nachgeholt.
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const packen = (von, nach) => new Promise((ja, nein) => { const neu = nach + '.neu'; execFile('tar', ['-czf', neu, '-C', von, '--exclude=*.neu', '.'], e => { if (e) { fs.rmSync(neu, { force: true }); return nein(e); } fs.chmodSync(neu, 0o600); fs.renameSync(neu, nach); ja(); }); });
const tagVon = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function createSicherung({ daten, geheim, zielVerlauf, zielSchluessel, vorher = () => {}, stunde = 3, behalten = 14, jetzt = () => new Date() }) {
  let fehler = '', laeuft = null; const alt = (d, art) => { try { return fs.readdirSync(d).filter(f => new RegExp('^' + art + '-\\d{4}-\\d\\d-\\d\\d\\.tar\\.gz$').test(f)).sort(); } catch (e) { return []; } };
  const letzte = () => { const f = alt(zielVerlauf, 'verlauf').pop(); return f ? fs.statSync(path.join(zielVerlauf, f)).mtimeMs : 0; };
  const machen = () => laeuft || (laeuft = (async () => {
    try { try { vorher(); } catch (e) { console.error('Aufräumen: ' + e.message); } const t = tagVon(jetzt());
      for (const [von, ziel, art] of [[daten, zielVerlauf, 'verlauf'], [geheim, zielSchluessel, 'schluessel']]) { fs.mkdirSync(ziel, { recursive: true, mode: 0o700 }); await packen(von, path.join(ziel, art + '-' + t + '.tar.gz')); alt(ziel, art).slice(0, -behalten).forEach(f => fs.rmSync(path.join(ziel, f), { force: true })); }
      fehler = ''; return {}; } catch (e) { fehler = 'Die letzte Sicherung hat nicht geklappt.'; console.error('Sicherung: ' + e.message); return { error: fehler }; } finally { laeuft = null; } })());
  const faellig = () => { const d = jetzt(), heute = new Date(d); heute.setHours(stunde, 0, 0, 0); if (heute > d) heute.setDate(heute.getDate() - 1); return letzte() < heute.getTime(); };
  return { machen, faellig, starten: () => { const sehen = () => { if (faellig()) machen(); }; setTimeout(sehen, 60e3).unref(); setInterval(sehen, 10 * 60e3).unref(); }, status: () => ({ letzte: letzte() || null, fehler, stunde }) };
}
module.exports = { createSicherung };
// ./heim.sh sichern
if (require.main === module) { const e = process.env; createSicherung({ daten: '/daten', geheim: '/geheim', zielVerlauf: e.SICHERUNG_VERLAUF || '/sicherung-verlauf', zielSchluessel: e.SICHERUNG_SCHLUESSEL || '/sicherung-schluessel' }).machen().then(r => { if (r.error) { console.error(r.error); process.exit(1); } console.log('Gesichert.'); }); }
