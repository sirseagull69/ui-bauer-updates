// Fertige Seiten bei Vercel online stellen. Kennt Electron nicht: fetch und die Ablage werden hereingereicht.
// Regel: Eine Seite geht erst hoch, wenn Vercel bestätigt, dass nur der angemeldete Besitzer sie öffnen kann.
const { createHash, randomBytes } = require('crypto');
const API = 'https://api.vercel.com';
const pause = ms => new Promise(r => setTimeout(r, ms));
const fehler = t => Object.assign(new Error(t), { klar: true });
const zu = p => !!(p && p.ssoProtection && p.ssoProtection.deploymentType === 'all');

// laden() liefert { key, projekte } oder null, sichern(x) legt es verschlüsselt ab, sichern(null) löscht es
function createOnline({ fetch, laden, sichern, warten = 1500, versuche = 80 }) {
  async function api(key, method, pfad, body, kopf) {
    let r;
    try { r = await fetch(API + pfad, { method, redirect: 'error', signal: AbortSignal.timeout(60000), headers: Object.assign({ Authorization: 'Bearer ' + key }, body && !kopf ? { 'Content-Type': 'application/json' } : {}, kopf), body: body && !kopf ? JSON.stringify(body) : body }); }
    catch (e) { throw fehler('Vercel ist nicht erreichbar. Prüf deine Internetverbindung.'); }
    const d = await r.json().catch(() => ({})), f = d.error || {};
    if (r.ok) return d;
    if (r.status === 401 || f.invalidToken) throw Object.assign(fehler('Der Schlüssel gilt nicht mehr. Verbinde Vercel in den Einstellungen neu.'), { status: r.status });
    if (r.status === 403) throw Object.assign(fehler('Der Schlüssel darf das nicht. Er braucht Zugriff auf alle Projekte.'), { status: 403 });
    if (r.status === 429) throw Object.assign(fehler('Vercel nimmt gerade nichts mehr an. Versuch es später noch mal.'), { status: 429 });
    throw Object.assign(fehler('Vercel meldet einen Fehler: ' + String(f.message || r.status).slice(0, 160)), { status: r.status });
  }
  const stand = () => { const s = laden(); if (!s || !s.key) throw fehler('Vercel ist noch nicht verbunden.'); return { key: s.key, projekte: s.projekte || [] }; };
  const sicher = f => async (...a) => { try { return await f(...a); } catch (e) { return { error: e.klar ? e.message : 'Das hat nicht geklappt.' }; } };

  // Immer ein neues Projekt: Ein vorhandenes mit demselben Namen gehört vielleicht zu etwas anderem
  async function anlegen(key, name) {
    for (let i = 0; i < 3; i++) {
      try { return await api(key, 'POST', '/v11/projects', { name: i ? name + '-' + randomBytes(2).toString('hex') : name, framework: null, ssoProtection: { deploymentType: 'all' } }); }
      catch (e) { if (e.status !== 409) throw e; }
    }
    throw fehler('Der Name ist schon vergeben. Nimm einen anderen.');
  }
  // Antwortet eine Adresse ohne Anmeldung mit der Seite, ist sie offen
  const offen = async url => { try { return (await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) })).ok; } catch (e) { return false; } };

  async function hoch({ name, html, projekt }) {
    const s = stand(), key = s.key; name = String(name || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'meine-seite'; html = Buffer.from(String(html), 'utf8');
    let p = null, neu = false;
    if (projekt && s.projekte.includes(projekt)) try { p = await api(key, 'GET', '/v9/projects/' + projekt); } catch (e) { if (e.status !== 404) throw e; }
    if (!p) { p = await anlegen(key, name); neu = true; s.projekte = s.projekte.filter(x => x !== projekt).concat(p.id); sichern(s); }
    const loeschen = async () => { await api(key, 'DELETE', '/v9/projects/' + p.id); s.projekte = s.projekte.filter(x => x !== p.id); sichern(s); };
    try {
      if (!zu(p)) { await api(key, 'PATCH', '/v9/projects/' + p.id, { ssoProtection: { deploymentType: 'all' } }); p = await api(key, 'GET', '/v9/projects/' + p.id); }
      if (!zu(p)) throw fehler('Vercel hat den Schutz nicht eingeschaltet. Deshalb ist nichts online gegangen.');
      const sha = createHash('sha1').update(html).digest('hex');
      await api(key, 'POST', '/v2/files', html, { 'Content-Type': 'application/octet-stream', 'x-vercel-digest': sha });
      let d = await api(key, 'POST', '/v13/deployments?skipAutoDetectionConfirmation=1', { name: p.name, project: p.id, target: 'production', files: [{ file: 'index.html', sha, size: html.length }], projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null } });
      for (let i = 0; d.readyState !== 'READY' || !(d.alias || []).length; i++) {
        if (/^(ERROR|CANCELED|BLOCKED)$/.test(d.readyState)) throw fehler('Vercel konnte die Seite nicht online stellen.');
        if (i >= versuche) { if (d.readyState === 'READY') break; throw fehler('Vercel braucht zu lange. Versuch es gleich noch mal.'); }
        await pause(warten); d = await api(key, 'GET', '/v13/deployments/' + d.id);
      }
      const alle = (d.alias || []).concat(d.url).filter(Boolean), url = 'https://' + alle.slice().sort((a, b) => a.length - b.length)[0];
      if ((await Promise.all(alle.map(a => offen('https://' + a)))).some(Boolean)) {
        try { await loeschen(); } catch (e) { throw fehler('Achtung: Die Seite ist ohne Anmeldung erreichbar und ließ sich nicht löschen. Lösch „' + p.name + '“ bitte bei Vercel.'); }
        throw fehler('Die Seite wäre für alle sichtbar gewesen. Ich habe sie wieder gelöscht.');
      }
      return { url, projekt: p.id };
    } catch (e) { if (neu && s.projekte.includes(p.id)) await loeschen().catch(() => {}); throw e; }
  }
  return {
    status: () => { const s = laden(); return { verbunden: !!(s && s.key) }; },
    verbinden: sicher(async key => { key = String(key || '').trim(); if (!/^[\w-]{16,200}$/.test(key)) throw fehler('Das sieht nicht nach einem Schlüssel von Vercel aus.');
      try { await api(key, 'GET', '/v9/projects?limit=1'); } catch (e) { throw e.status === 401 || e.status === 403 ? fehler('Vercel nimmt den Schlüssel nicht an. Er braucht Zugriff auf alle Projekte.') : e; }
      sichern({ key, projekte: (laden() || {}).projekte || [] }); return {}; }),
    // Die Liste der eigenen Seiten bleibt, damit sie nach neuem Verbinden weiter aktualisiert werden können
    trennen: sicher(async () => { const s = laden(); sichern(s && (s.projekte || []).length ? { projekte: s.projekte } : null); return {}; }),
    hoch: sicher(hoch),
    // Gelöscht wird nur, was der Builder selbst angelegt hat
    weg: sicher(async projekt => { const s = stand(); if (!s.projekte.includes(projekt)) throw fehler('Diese Seite gehört nicht zum Builder.');
      try { await api(s.key, 'DELETE', '/v9/projects/' + projekt); } catch (e) { if (e.status !== 404) throw e; } s.projekte = s.projekte.filter(x => x !== projekt); sichern(s); return {}; })
  };
}
module.exports = { createOnline };
