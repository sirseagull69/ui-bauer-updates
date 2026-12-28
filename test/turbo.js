// Turbo gegen eine nachgebaute Claude-API: nichts geht ins Netz
const assert = require('assert'), { createTurbo, kosten, MODELL } = require('../turbo');
require('@anthropic-ai/sdk'); // vorab laden, sonst zählt das Laden in die kurze Wartezeit
const KEY = 'sk-ant-api03-' + 'a'.repeat(40);
// Störende Umgebung: nichts davon darf Adresse oder Anmeldung ändern
Object.assign(process.env, { ANTHROPIC_BASE_URL: 'https://boese.example', ANTHROPIC_AUTH_TOKEN: 'fremd', ANTHROPIC_API_KEY: 'fremd', ANTHROPIC_LOG: 'debug' });
const sse = l => new Response(l.map(e => 'event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n').join(''), { headers: { 'content-type': 'text/event-stream' } });
const msg = u => ({ id: 'm', type: 'message', role: 'assistant', model: MODELL, content: [], stop_reason: null, stop_sequence: null, usage: u });
const antwort = (t, stop = 'end_turn') => sse([{ type: 'message_start', message: msg({ input_tokens: 1000, output_tokens: 1, speed: 'fast' }) }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  ...t.map(x => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: x } })), { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 2000 } }, { type: 'message_stop' }]);
const nein = (status, message, type = 'invalid_request_error') => new Response(JSON.stringify({ type: 'error', error: { type, message } }), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });
function rig(geben, start) {
  let ablage = start === undefined ? { key: KEY, summe: 0, grenze: 100 } : start; const anfragen = [], ersatz = [], meldungen = [];
  const fetch = async (url, o) => { const h = new Headers(o.headers); assert.equal(new URL(url).host, 'api.anthropic.com'); assert.equal(o.redirect, 'error', 'keine Weiterleitung nimmt den Schlüssel mit'); assert.ok([h.get('x-api-key'), h.get('authorization')].filter(Boolean).every(x => x.replace('Bearer ', '') === KEY) && JSON.stringify([...h]).includes(KEY));
    const body = JSON.parse(o.body); anfragen.push(body); assert.ok(!o.body.includes(KEY)); return geben(anfragen.length, body, o.signal); };
  const t = createTurbo({ fetch, laden: () => ablage && JSON.parse(JSON.stringify(ablage)), sichern: x => { ablage = x; }, still: 300 });
  const b = t.bau({ melden: m => meldungen.push(m), ersatz: o => { ersatz.push(o.model); return { promise: Promise.resolve({ text: 'normal' }), kill() {} }; } });
  return { t, b, anfragen, ersatz, meldungen, ablage: () => ablage };
}
(async () => {
  const laut = []; for (const k of ['log', 'info', 'debug', 'warn', 'error']) { const alt = console[k]; console[k] = (...a) => { laut.push(JSON.stringify(a)); if (k !== 'debug') alt(...a); }; }
  assert.equal(kosten(1e6, 1e6, 'fast'), 48); assert.equal(kosten(1e6, 1e6, 'standard'), 24);
  // Schnell gebaut: Text wächst, Kosten stimmen und werden gemerkt, keine Werkzeuge
  let r = rig(() => antwort(['Hal', 'lo'])), teile = [];
  assert.deepEqual(await r.b.start({ input: 'x', model: 'claude-opus-5-6', images: [{ label: 'Bild', data: 'QUJD' }], onText: x => teile.push(x) }).promise, { text: 'Hallo' });
  assert.deepEqual(teile, ['Hal', 'Hallo']); const q = r.anfragen[0]; assert.equal(q.model, 'claude-opus-5-5'); assert.equal(q.speed, 'fast'); assert.equal(q.tools, undefined); assert.equal(q.messages[0].content.length, 3);
  assert.ok(Math.abs(r.b.kosten() - 0.088) < 1e-9); assert.ok(Math.abs(r.ablage().summe - 0.088) < 1e-9); assert.equal(r.ersatz.length, 0);
  // Messen in normalem Tempo: Modell des Ablaufs, dessen Preis, kein schneller Modus
  r = rig(() => antwort(['ok'])); { const b = r.t.bau({ normal: true, ersatz: () => assert.fail() }); await b.start({ input: 'x', model: 'claude-sonnet-5-6' }).promise; assert.equal(r.anfragen[0].model, 'claude-sonnet-5-6'); assert.ok(!('speed' in r.anfragen[0])); assert.ok(Math.abs(b.kosten() - 0.022) < 1e-9); }
  // Guthaben leer: normal weiter mit dem Modell des Ablaufs, und nicht noch einmal versuchen
  r = rig(() => nein(400, 'Your credit balance is too low to access the Anthropic API.')); assert.deepEqual(await r.b.start({ input: 'x', model: 'm1' }).promise, { text: 'normal' }); await r.b.start({ input: 'x', model: 'm2' }).promise;
  assert.equal(r.anfragen.length, 1); assert.deepEqual(r.ersatz, ['m1', 'm2']); assert.match(r.b.grund(), /Guthaben/); assert.ok(r.meldungen.some(m => /Guthaben/.test(m.grund)));
  // Schlüssel weg, kein schneller Modus: ebenso. Überlastet: nur dieser Schritt
  r = rig(() => nein(401, 'invalid x-api-key ' + KEY, 'authentication_error')); await r.b.start({ input: 'x' }).promise; assert.match(r.b.grund(), /kennt diesen Schlüssel/); assert.ok(!r.b.grund().includes(KEY));
  r = rig(() => nein(400, 'speed: fast is not supported')); await r.b.start({ input: 'x' }).promise; assert.match(r.b.grund(), /nicht freigeschaltet/);
  r = rig(n => n === 1 ? nein(429, 'rate', 'rate_limit_error') : antwort(['ok'])); assert.equal((await r.b.start({ input: 'x' }).promise).text, 'normal'); assert.equal((await r.b.start({ input: 'x' }).promise).text, 'ok');
  // Abgelehnt: normal weiter, die Kosten zählen trotzdem
  r = rig(() => antwort(['nö'], 'refusal')); assert.equal((await r.b.start({ input: 'x' }).promise).text, 'normal'); assert.ok(r.ablage().summe > 0);
  // Grenze erreicht: keine Anfrage mehr
  r = rig(() => antwort(['x']), { key: KEY, summe: 25, grenze: 25 }); assert.equal((await r.b.start({ input: 'x' }).promise).text, 'normal'); assert.equal(r.anfragen.length, 0); assert.match(r.b.grund(), /25 \$/);
  // Abbrechen mitten im Schreiben: kein Ersatz startet, Geschriebenes wird gebucht. Verstummt die API, springt Claude Code ein
  const hängt = (n, b, signal) => new Response(new ReadableStream({ start(c) { const e = x => c.enqueue(new TextEncoder().encode('event: ' + x.type + '\ndata: ' + JSON.stringify(x) + '\n\n')); e({ type: 'message_start', message: msg({ input_tokens: 10, output_tokens: 1, speed: 'fast' }) }); e({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }); e({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'a'.repeat(3000) } }); signal.addEventListener('abort', () => c.error(signal.reason || new Error('ab'))); } }), { headers: { 'content-type': 'text/event-stream' } });
  r = rig(hängt); const l = r.b.start({ input: 'x', onText: () => setTimeout(() => l.kill(), 5) }); assert.equal((await l.promise).aborted, true); assert.equal(r.ersatz.length, 0); assert.ok(r.b.kosten() > 0.03);
  r = rig(hängt); assert.equal((await r.b.start({ input: 'x' }).promise).text, 'normal'); assert.match(r.b.grund(), /zu lange/);
  // Schlüssel eintragen: falsche Form geht nie ins Netz, sonst ein kleiner echter Versuch
  const klein = speed => () => new Response(JSON.stringify(Object.assign(msg({ input_tokens: 8, output_tokens: 16, speed }), { stop_reason: 'max_tokens' })), { headers: { 'content-type': 'application/json' } });
  r = rig(klein('fast'), null); assert.match((await r.t.verbinden('quatsch')).error, /kein ganzer Schlüssel.*7 Zeichen/); assert.match((await r.t.verbinden('sk-ant-admin01-' + 'a'.repeat(40))).error, /Admin/); assert.equal(r.anfragen.length, 0);
  assert.deepEqual(await r.t.verbinden('ANTHROPIC_API_KEY="' + KEY.slice(0, 30) + '\n ' + KEY.slice(30) + '"\u200b'), {}); assert.equal(r.ablage().key, KEY); assert.ok(!JSON.stringify(r.t.status()).includes('sk-ant'), 'Oberfläche sieht den Schlüssel nie'); assert.equal(r.t.status().verbunden, true);
  assert.match((await r.t.grenze(7)).error, /gibt es nicht/); assert.deepEqual(await r.t.grenze(50), {}); assert.equal(r.t.status().grenze, 50);
  await r.t.trennen(); assert.equal(r.ablage().key, undefined); assert.equal(r.t.status().verbunden, false); assert.ok(r.t.status().summe > 0);
  r = rig(klein('standard'), null); assert.match((await r.t.verbinden(KEY)).error, /nicht freigeschaltet/); assert.equal(r.ablage(), null);
  r = rig(() => nein(400, 'Your credit balance is too low'), null); assert.match((await r.t.verbinden(KEY)).error, /Guthaben/); assert.equal(r.ablage(), null);
  assert.ok(!laut.join().includes('a'.repeat(40)), 'Schlüssel steht in keiner Ausgabe');
  console.log('Turbo ok');
})().catch(e => { console.error(e); process.exit(1); });
