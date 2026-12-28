// Fertige Seiten bei Vercel online stellen. Kennt Electron nicht: fetch und die Ablage werden hereingereicht.
// Regel: Eine Seite geht erst hoch, wenn Vercel bestätigt, dass nur der angemeldete Besitzer sie öffnen kann.
const { createHash, randomBytes } = require('crypto');
const API = 'https://api.vercel.com';
const pause = ms => new Promise(r => setTimeout(r, ms));
const fehler = t => Object.assign(new Error(t), { klar: true });
// Was gerade lief, damit eine Ablehnung sagt, woran es hängt
const SCHRITT = [[/^POST \/v11\/projects/, 'Projekt anlegen'], [/^PATCH \/v9\/projects/, 'Schutz einschalten'], [/^GET \/v9\/projects/, 'Projekte ansehen'], [/^DELETE /, 'Seite löschen'], [/files|deployments/, 'Seite hochladen']];
const zu = p => !!(p && p.ssoProtection && p.ssoProtection.deploymentType === 'all');

// laden() liefert { key, projekte } oder null, sichern(x) legt es verschlüsselt ab, sichern(null) löscht es
function createOnline({ fetch, laden, sichern, warten = 1500, versuche = 80 }) {
  async function api(z, method, pfad, body, kopf) {
    const key = z.key; let r; const was = (SCHRITT.find(x => x[0].test(method + ' ' + pfad)) || [0, 'Anmelden'])[1];
    if (z.team) pfad += (pfad.includes('?') ? '&' : '?') + 'teamId=' + encodeURIComponent(z.team);
    try { r = await fetch(API + pfad, { method, redirect: 'error', signal: AbortSignal.timeout(60000), headers: Object.assign({ Authorization: 'Bearer ' + key }, body && !kopf ? { 'Content-Type': 'application/json' } : {}, kopf), body: body && !kopf ? JSON.stringify(body) : body }); }
    catch (e) { throw fehler('Vercel ist nicht erreichbar. Prüf deine Internetverbindung.'); }
    const d = await r.json().catch(() => ({})), f = d.error || {};
    if (r.ok) return d;
    const grund = String(f.message || f.code || 'Fehler ' + r.status).split(key).join('…').replace(/vc[a-z]_\w+/g, '…').slice(0, 200);
    if (r.status === 401 || f.invalidToken) throw Object.assign(fehler('Vercel kennt diesen Schlüssel nicht. Er ist falsch, abgelaufen oder gelöscht.'), { status: r.status, schluessel: true, ungueltig: true });
    if (r.status === 403) throw Object.assign(fehler('Vercel lehnt „' + was + '“ ab: ' + grund), { status: 403, schluessel: true });
    if (r.status === 429) throw Object.assign(fehler('Vercel nimmt gerade nichts mehr an. Versuch es später noch mal.'), { status: 429 });
    throw Object.assign(fehler('Vercel meldet einen Fehler: ' + grund), { status: r.status });
  }
  const stand = () => { const s = laden(); if (!s || !s.key) throw fehler('Vercel ist noch nicht verbunden.'); return { key: s.key, team: s.team, projekte: s.projekte || [] }; };
  // Ein Schlüssel fürs ganze Konto braucht das Team ausdrücklich, einer für ein Team kennt es schon
  async function teamVon(key) {
    try { const t = (await api({ key }, 'GET', '/v5/user/tokens/current')).token || {}, sc = t.scopes || []; const eins = sc.filter(x => x.type === 'team' && x.teamId); if (!sc.some(x => x.type === 'user')) return eins.length === 1 ? eins[0].teamId : ''; } catch (e) { if (e.ungueltig) throw e; }
    try { return ((await api({ key }, 'GET', '/v2/user')).user || {}).defaultTeamId || ''; } catch (e) { if (e.ungueltig) throw e; return ''; }
  }
  const sicher = f => async (...a) => { try { return await f(...a); } catch (e) { return Object.assign({ error: e.klar ? e.message : 'Das hat nicht geklappt.' }, e.schluessel ? { schluessel: true } : {}); } };

  // Immer ein neues Projekt: Ein vorhandenes mit demselben Namen gehört vielleicht zu etwas anderem
  async function anlegen(key, name) {
    let mit = { ssoProtection: { deploymentType: 'all' } };
    for (let i = 0; i < 4; i++) {
      try { return await api(key, 'POST', '/v11/projects', Object.assign({ name: i ? name + '-' + randomBytes(2).toString('hex') : name, framework: null }, mit)); }
      // Verboten ist vielleicht nur der Schutz beim Anlegen: dann leer anlegen, hoch() schaltet ihn danach ein und prüft ihn vor dem Hochladen
      catch (e) { if (e.status === 403 && mit) { mit = null; i = -1; } else if (e.status !== 409) throw e; }
    }
    throw fehler('Der Name ist schon vergeben. Nimm einen anderen.');
  }
  // Antwortet eine Adresse ohne Anmeldung mit der Seite, ist sie offen
  const offen = async url => { try { return (await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) })).ok; } catch (e) { return false; } };

  async function hoch({ name, html, projekt }) {
    const s = stand(); if (s.team === undefined) { s.team = await teamVon(s.key); sichern(s); } const key = s; name = String(name || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'meine-seite'; html = Buffer.from(String(html), 'utf8');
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
      const team = await teamVon(key); await api({ key, team }, 'GET', '/v9/projects?limit=1');
      sichern({ key, team, projekte: (laden() || {}).projekte || [] }); return {}; }),
    // Die Liste der eigenen Seiten bleibt, damit sie nach neuem Verbinden weiter aktualisiert werden können
    trennen: sicher(async () => { const s = laden(); sichern(s && (s.projekte || []).length ? { projekte: s.projekte } : null); return {}; }),
    hoch: sicher(hoch),
    // Gelöscht wird nur, was der Builder selbst angelegt hat
    weg: sicher(async projekt => { const s = stand(); if (!s.projekte.includes(projekt)) throw fehler('Diese Seite gehört nicht zum Builder.');
      try { await api(s, 'DELETE', '/v9/projects/' + projekt); } catch (e) { if (e.status !== 404) throw e; } s.projekte = s.projekte.filter(x => x !== projekt); sichern(s); return {}; })
  };
}
module.exports = { createOnline };
