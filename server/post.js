// Anfragen verschicken. Jede wird zuerst auf die Platte geschrieben und erst gelöscht, wenn der Mailserver sie angenommen hat.
const fs = require('fs'), path = require('path'), { randomUUID } = require('crypto'), { schreibe } = require('./ablage');
const MINUTE = 60000;

function createPost({ ordner, transport, absender, ablage, jetzt = Date.now }) {
  const kasten = path.join(ordner, 'warteschlange'); fs.mkdirSync(kasten, { recursive: true, mode: 0o700 });
  const dateien = () => fs.readdirSync(kasten).filter(f => /^[\w-]+\.json$/.test(f));
  const lies = f => { try { return JSON.parse(fs.readFileSync(path.join(kasten, f), 'utf8')); } catch (e) { return null; } };
  let laeuft = null, nochmal = false;

  function brief(b, seite) {
    const ort = seite.domains[0] || seite.adresse || seite.name;
    return {
      from: { name: ('Website ' + (seite.angaben.betreiber || seite.titel || seite.name)).slice(0, 100), address: absender }, to: { name: '', address: seite.empfaenger },
      ...(b.antwort ? { replyTo: { name: '', address: b.antwort } } : {}), subject: 'Neue Anfrage über ' + ort,
      text: b.felder.map(f => f.label + (/[?!.]$/.test(f.label) ? '' : ':') + '\n' + f.wert).join('\n\n') + '\n\n--\nGesendet über das Kontaktformular auf ' + ort + ' am ' + new Date(b.zeit).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'short' }) + ' Uhr.\n' + (b.antwort ? 'Mit „Antworten“ schreibst du direkt an ' + b.antwort + '.' : 'Es wurde keine E-Mail-Adresse angegeben, „Antworten“ erreicht den Absender nicht.'),
      messageId: '<' + b.id + '@' + absender.split('@')[1] + '>', headers: { 'Auto-Submitted': 'auto-generated' }, disableFileAccess: true, disableUrlAccess: true
    };
  }
  async function runde(alle) {
    for (const f of dateien()) {
      const b = lies(f); if (!b || (!alle && b.naechster > jetzt())) continue;
      const seite = ablage.hat(b.seite) && ablage.hole(b.seite);
      try { if (!seite || !seite.empfaenger) throw Object.assign(new Error(), { code: 'KEIN_EMPFAENGER' }); await transport.sendMail(brief(b, seite)); fs.rmSync(path.join(kasten, f), { force: true }); }
      catch (e) {
        // Nur der Fehlercode, nie der Inhalt der Anfrage
        b.versuche++; b.fehler = [e.code, e.responseCode].filter(Boolean).join(' ') || 'unbekannt'; b.naechster = jetzt() + Math.min(60, 2 ** b.versuche) * MINUTE;
        console.error('Anfrage für „' + b.seite + '“ noch nicht verschickt (Versuch ' + b.versuche + ', ' + b.fehler + ')');
        if (fs.existsSync(path.join(kasten, f))) schreibe(path.join(kasten, f), JSON.stringify(b));
      }
    }
  }
  // Nie zwei Runden gleichzeitig, sonst ginge eine Anfrage doppelt raus
  function schicke(alle) {
    if (laeuft) { nochmal = true; return laeuft; }
    return laeuft = (async () => { try { await runde(alle); while (nochmal) { nochmal = false; await runde(false); } } finally { laeuft = null; } })();
  }
  return {
    schicke,
    annehmen(seite, felder, antwort) { const b = { id: randomUUID(), seite, felder, antwort, zeit: jetzt(), versuche: 0, naechster: 0 }; schreibe(path.join(kasten, b.id + '.json'), JSON.stringify(b)); schicke().catch(e => console.error('Versand: ' + e.code)); },
    offen(seite) { const l = dateien().map(lies).filter(b => b && (!seite || b.seite === seite)); return { anzahl: l.length, aelteste: l.length ? Math.min(...l.map(b => b.zeit)) : 0, fehler: (l.find(b => b.fehler) || {}).fehler || '' }; },
    vergiss(seite) { for (const f of dateien()) if ((lies(f) || {}).seite === seite) fs.rmSync(path.join(kasten, f), { force: true }); }
  };
}
module.exports = { createPost };
