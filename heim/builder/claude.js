// Startet das unveränderte Claude Code mit Nils' eigenem Zugang. Der Schlüssel aus „claude setup-token“ liegt in geheim/claude.json,
// geht nur an den einen Prozess von Claude Code und nie an die Oberfläche, ins Protokoll oder an den Prüfer.
const path = require('path'), { runClaude, LOGIN } = require('../../runner'), { lesen } = require('./ablage');
const TAG = 864e5, NEU = 'Claude ist auf dem Server nicht angemeldet oder der Schlüssel gilt nicht mehr. Auf dem Server eingeben: ./heim.sh claude';
// Diese Variablen gingen dem Abo vor oder leiteten Anfragen um. Auf dem Server gibt es sie deshalb nicht
const FREMD = /^(ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDE_CODE_OAUTH|AWS_|GOOGLE_|VERTEX_)/;

function createClaude(ordner, { starten = runClaude, jetzt = Date.now } = {}) {
  for (const k of Object.keys(process.env)) if (FREMD.test(k) && !(k === 'ANTHROPIC_BASE_URL' && process.env.GNISTA_TEST === '1')) delete process.env[k];
  let zuletzt = null; const zugang = () => { const x = lesen(path.join(ordner, 'claude.json')); return x && typeof x.token === 'string' && x.token ? x : null; };
  function lauf(o) {
    const z = zugang(); if (!z) return { promise: Promise.resolve({ error: NEU }), kill: () => {} };
    const r = starten(Object.assign({}, o, { umgebung: { CLAUDE_CODE_OAUTH_TOKEN: z.token, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR || '/tmp/claude', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' } }));
    return { kill: r.kill, promise: r.promise.then(a => {
      if (a.error === LOGIN) { zuletzt = { ok: false, am: jetzt(), text: NEU }; return { error: NEU }; }
      if (a.error && /mit Code null beendet/.test(a.error)) return { error: 'Claude Code wurde beendet, wahrscheinlich war der Speicher zu knapp. Versuch es noch mal.' };
      if (!a.error) zuletzt = { ok: true, am: jetzt() }; else if (!a.aborted) zuletzt = Object.assign({}, zuletzt, { fehler: String(a.error).slice(0, 200) }); return a; }) };
  }
  const status = () => { const z = zugang(); return { da: !!z, laeuftAb: z && Number(z.seit) ? Number(z.seit) + 365 * TAG : null, zuletzt }; };
  // Eine winzige echte Anfrage, zählt auf das Abo
  const testen = async sysFile => { const r = await lauf({ input: 'Antworte nur mit dem Wort ok.', model: 'claude-haiku-5-5', effort: 'low', sysFile, cwd: '/tmp', frist: 60e3 }).promise; return r.error ? { error: r.error } : { ok: true }; };
  return { lauf, status, testen };
}
module.exports = { createClaude, NEU };
