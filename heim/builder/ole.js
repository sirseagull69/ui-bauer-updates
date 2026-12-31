// „Zu Ole schicken“. Ole bekommt eine fertige Seite und legt sie als Website an, beim nächsten Mal als neue Fassung derselben Seite.
// Der Zugang ist ein eigener Schlüssel, der in Ole nur hochladen darf. Was Ole dafür können muss, steht in heim/README.md.
const fehler = t => Object.assign(new Error(t), { klar: true });
function createOle({ adresse, fetch, laden, sichern }) {
  const da = /^https?:\/\/[^\s/]+$/.test(adresse || '');
  async function api(key, method, pfad, body) {
    let r; try { r = await fetch(adresse + pfad, { method, redirect: 'error', signal: AbortSignal.timeout(60000), headers: Object.assign({ Authorization: 'Bearer ' + key }, body ? { 'Content-Type': 'application/json' } : {}), body: body && JSON.stringify(body) }); }
    catch (e) { throw fehler('Ole ist gerade nicht erreichbar.'); }
    const d = await r.json().catch(() => ({})); if (r.ok) return d;
    if (r.status === 401 || r.status === 403) throw fehler('Ole lehnt den Schlüssel ab. Er ist falsch oder darf nicht hochladen.');
    if (r.status === 404 || r.status === 405) throw fehler('Ole kennt das Hochladen aus dem Builder noch nicht.');
    throw fehler('Ole meldet einen Fehler (' + r.status + ').');
  }
  const sicher = f => async x => { try { return await f(x); } catch (e) { return { error: e.klar ? e.message : 'Das hat nicht geklappt.' }; } };
  return {
    status: () => ({ da, verbunden: da && !!(laden() || {}).key }),
    verbinden: sicher(async key => { if (!da) throw fehler('Die Adresse von Ole ist auf dem Server noch nicht eingetragen.'); key = String(key || '').trim(); if (!/^[\x21-\x7e]{16,300}$/.test(key)) throw fehler('Das sieht nicht nach einem Schlüssel aus.'); await api(key, 'GET', '/api/builder/v1/status'); sichern({ key }); return {}; }),
    trennen: sicher(async () => { sichern(null); return {}; }),
    hoch: sicher(async ({ kennung, name, html }) => { const s = laden(); if (!da || !s || !s.key) throw fehler('Ole ist noch nicht verbunden.'); if (!/^[A-Za-z0-9_-]{1,60}$/.test(String(kennung)) || typeof html !== 'string' || !html) throw fehler('Diese Seite lässt sich nicht verschicken.');
      const r = await api(s.key, 'PUT', '/api/builder/v1/seiten/' + kennung, { name: String(name || 'Seite').slice(0, 80), html }); return { url: /^https?:\/\//.test(r.url) ? String(r.url).slice(0, 300) : '', fassung: Number(r.fassung) || 1, neu: r.neu === true }; })
  };
}
module.exports = { createOle };
