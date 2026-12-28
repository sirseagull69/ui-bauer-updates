// Online stellen gegen ein nachgebautes Vercel: nichts geht ins Netz
const assert = require('assert'), { createOnline } = require('../online');
const KEY = 'vcp_' + 'a'.repeat(24);
function rig(o = {}) {
  const log = [], P = new Map(); let ablage = o.ablage || null, n = 0, hochgeladen = null;
  const J = (status, d = {}) => ({ ok: status < 300, status, json: async () => d });
  const fetch = async (url, q = {}) => {
    const u = new URL(url), m = q.method || 'GET';
    if (u.host !== 'api.vercel.com') { assert.ok(!(q.headers || {}).Authorization, 'Schlüssel nie an die Seite selbst'); log.push('prüft ' + u.host); return J(o.offen ? 200 : 401); }
    log.push(m + ' ' + u.pathname); if (q.headers.Authorization !== 'Bearer ' + KEY) return J(403, { error: { invalidToken: true } });
    if (u.pathname === '/v5/user/tokens/current') return J(200, { token: { scopes: [{ type: o.konto ? 'user' : 'team', teamId: o.konto ? undefined : 'team_x' }] } });
    if (u.pathname === '/v2/user') return J(200, { user: { defaultTeamId: 'team_y' } });
    assert.equal(u.searchParams.get('teamId'), o.konto ? 'team_y' : 'team_x');
    const id = u.pathname.split('/')[3], b = typeof q.body === 'string' ? JSON.parse(q.body) : q.body;
    if (m === 'POST' && u.pathname === '/v11/projects') { if (o.verboten || (o.nurOhne && b.ssoProtection)) return J(403, { error: { code: 'forbidden', message: 'Not authorized ' + KEY } }); if ((o.belegt || []).includes(b.name)) return J(409, { error: {} }); if (!o.nurOhne) assert.equal(b.ssoProtection.deploymentType, 'all'); const p = { id: 'prj_' + ++n, name: b.name, ssoProtection: o.ohneSchutz ? null : b.ssoProtection }; P.set(p.id, p); return J(200, p); }
    if (u.pathname === '/v9/projects') return J(200, { projects: [] });
    if (u.pathname.startsWith('/v9/projects/')) { if (!P.has(id)) return J(404); if (m === 'DELETE') P.delete(id); if (m === 'PATCH' && !o.ohneSchutz) P.get(id).ssoProtection = b.ssoProtection; return J(200, P.get(id)); }
    if (u.pathname === '/v2/files') { hochgeladen = b.toString(); return J(200); }
    if (m === 'POST') { assert.equal(b.target, 'production'); assert.equal(b.files[0].file, 'index.html'); return J(200, { id: 'dpl_1', readyState: 'QUEUED' }); }
    return J(200, { id: 'dpl_1', readyState: o.kaputt ? 'ERROR' : 'READY', alias: ['seite-konto.vercel.app', 'seite.vercel.app'], url: 'seite-abc123.vercel.app' });
  };
  const on = createOnline({ fetch, laden: () => ablage, sichern: x => { ablage = x && JSON.parse(JSON.stringify(x)); }, warten: 1 });
  return { on, log, P, html: () => hochgeladen, ablage: () => ablage };
}
(async () => {
  let r = rig(); assert.equal(r.on.status().verbunden, false); assert.match((await r.on.hoch({ name: 'x', html: 'y' })).error, /nicht verbunden/);
  assert.match((await r.on.verbinden('quatsch')).error, /nicht nach einem Schlüssel/); assert.match((await r.on.verbinden('b'.repeat(24))).error, /kennt diesen Schlüssel nicht/); assert.equal(r.ablage(), null);
  assert.deepEqual(await r.on.verbinden(' ' + KEY + ' '), {}); assert.equal(r.on.status().verbunden, true);
  // Hochladen, aktualisieren im selben Projekt, offline nehmen
  let x = await r.on.hoch({ name: 'Seite', html: '<h1>Grüße</h1>' }); assert.deepEqual(x, { url: 'https://seite.vercel.app', projekt: 'prj_1' }); assert.equal(r.html(), '<h1>Grüße</h1>');
  assert.equal(r.log.filter(l => l.startsWith('prüft')).length, 3, 'alle Adressen werden ohne Anmeldung geprüft');
  assert.equal((await r.on.hoch({ name: 'seite', html: 'neu', projekt: 'prj_1' })).projekt, 'prj_1'); assert.equal(r.P.size, 1);
  // Schutz bei Vercel abgeschaltet: vor dem Aktualisieren wieder an
  r.P.get('prj_1').ssoProtection = null; await r.on.hoch({ name: 'seite', html: 'neu', projekt: 'prj_1' }); assert.equal(r.P.get('prj_1').ssoProtection.deploymentType, 'all');
  // Fremde Projekte bleiben unberührt
  r.P.set('prj_fremd', { id: 'prj_fremd' }); assert.match((await r.on.weg('prj_fremd')).error, /gehört nicht/); assert.ok(r.P.has('prj_fremd'));
  assert.deepEqual(await r.on.weg('prj_1'), {}); assert.ok(!r.P.has('prj_1')); assert.deepEqual(r.ablage().projekte, []);
  await r.on.trennen(); assert.equal(r.ablage(), null);
  const mit = async o => { const q = rig(o); await q.on.verbinden(KEY); return q; };
  // Ohne bestätigten Schutz geht keine Datei hoch, und das leere Projekt verschwindet
  r = await mit({ ohneSchutz: true }); assert.match((await r.on.hoch({ name: 'x', html: 'geheim' })).error, /Schutz nicht/); assert.equal(r.html(), null); assert.equal(r.P.size, 0);
  // Trotzdem offen: sofort wieder löschen
  r = await mit({ offen: true }); assert.match((await r.on.hoch({ name: 'x', html: 'y' })).error, /wieder gelöscht/); assert.equal(r.P.size, 0);
  r = await mit({ kaputt: true }); assert.match((await r.on.hoch({ name: 'x', html: 'y' })).error, /nicht online/); assert.equal(r.P.size, 0);
  // Ablehnung nennt Schritt und Grund, nie den Schlüssel, und fragt nach einem neuen
  r = await mit({ verboten: true }); x = await r.on.hoch({ name: 'x', html: 'y' }); assert.equal(x.schluessel, true); assert.match(x.error, /„Projekt anlegen“ ab: Not authorized/); assert.ok(!x.error.includes(KEY));
  // Schutz nur nachträglich erlaubt: leer anlegen, einschalten, dann erst hochladen
  r = await mit({ nurOhne: true }); x = await r.on.hoch({ name: 'x', html: 'y' }); assert.equal(r.P.get(x.projekt).ssoProtection.deploymentType, 'all'); assert.ok(r.log.findIndex(l => l.startsWith('PATCH')) < r.log.indexOf('POST /v2/files'));
  // Schlüssel fürs ganze Konto: das Team geht ausdrücklich mit
  r = await mit({ konto: true }); assert.ok((await r.on.hoch({ name: 'x', html: 'y' })).url);
  // Name schon im Konto: neues Projekt mit Zusatz statt das vorhandene zu überschreiben
  r = await mit({ belegt: ['laden'] }); x = await r.on.hoch({ name: 'laden', html: 'y' }); assert.match(r.P.get(x.projekt).name, /^laden-[0-9a-f]{4}$/);
  console.log('Online ok');
})().catch(e => { console.error(e); process.exit(1); });
