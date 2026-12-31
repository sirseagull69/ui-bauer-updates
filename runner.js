// Startet das installierte Claude Code ohne Oberfläche (claude -p) und liest die Antwort als Stream.
const { spawn, execFile } = require('child_process');

const BASIS = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages'];
// Jeder Eintrag ist ein Schalter mit seinem Wert. Die Werkzeugsperre steht doppelt da: mindestens eine davon muss bleiben.
const SCHALTER = [['--tools', '""'], ['--disallowedTools', '"*"'], ['--max-turns', '1'], ['--no-session-persistence'], ['--strict-mcp-config'], ['--disable-slash-commands']];
const SPERRE = ['--tools', '--disallowedTools'];
const ALT = 'Dein Claude Code ist zu alt oder zu neu für diese App: Es lässt sich nicht ohne Werkzeuge starten. Aktualisier Claude Code und die App und versuch es noch mal.';
const OFFEN = 'Claude Code ist mit Werkzeugen gestartet, obwohl die App sie gesperrt hat. Zur Sicherheit wurde abgebrochen. Aktualisier Claude Code und die App und versuch es noch mal.';
// Welche Schalter mitgehen. ohne: Namen, die dieses Claude Code nicht kennt. null heißt: ohne Sperre wird nicht gestartet.
function schalter(ohne) {
  ohne = ohne || [];
  if (!SPERRE.some(x => !ohne.includes(x))) return null;
  return BASIS.concat(...SCHALTER.filter(x => !ohne.includes(x[0])));
}
// Den unbekannten Schalter aus der Fehlermeldung lesen
const unbekannt = err => { const m = String(err || '').match(/(?:unknown option|unknown argument|unrecognized (?:option|argument))s?:?\s*['"`]?(--[a-z-]+)/i); return m ? m[1] : null; };

const LOGIN = 'Deine Anmeldung bei Claude Code ist abgelaufen. Öffne die PowerShell, gib „claude.cmd auth login“ ein und melde dich im Browser an. Danach einfach noch mal bauen.';

// Ohne persönliche Notizen (CLAUDE.md, Gedächtnis), Erweiterungen und Hooks: nichts Privates soll in gebauten Seiten landen
const SAUBER = { CLAUDE_CODE_SAFE_MODE: '1', CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' };

// Meldungen von Claude Code verständlich machen
function klartext(t) {
  t = String(t || '');
  if (/authenticat|auth login|log ?in|invalid api key/i.test(t)) return LOGIN;
  if (/(usage|session|weekly|hour|opus|sonnet)?\s*limit (reached|exceeded)|hit your (\w+ )?limit|out of (extra )?usage/i.test(t)) { const w = t.match(/resets?\s+(?:at\s+)?([^|\n(.]{2,30})/i); return 'Dein Claude-Kontingent ist gerade aufgebraucht.' + (w ? ' Es wird zurückgesetzt: ' + w[1].trim() + '.' : ' Versuch es später noch mal.'); }
  if (/prompt is too long|input is too long|context (window|length)/i.test(t)) return 'Das ist zu viel Text auf einmal für Claude. Kürz den Auftrag oder fang mit einer kleineren Seite neu an.';
  if (/overloaded|\b529\b/i.test(t)) return 'Claude ist gerade überlastet. Versuch es in ein paar Minuten noch mal.';
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|fetch failed|connection error|unable to connect/i.test(t)) return 'Keine Verbindung zu Claude. Prüf dein Internet und versuch es noch mal.';
  if (/issue with the selected model|model.{0,60}(not exist|not found|no access|not available)/i.test(t)) return 'Dieses Modell kannst du mit deinem Claude gerade nicht nutzen. Wähl in den Einstellungen ein anderes.';
  return t.slice(0, 400);
}
const STILL = 6 * 60 * 1000; // so lange darf Claude Code gar nichts melden

function once({ input, images, model, effort, sysFile, cwd, onText, onThink, onModel, onNutzung, onWarten, ohne, frist, umgebung }) {
  const args = schalter(ohne); if (!args) return { promise: Promise.resolve({ error: ALT }), kill: () => {} };
  const pics = images && images.length;
  if (pics) args.push('--input-format', 'stream-json');
  if (sysFile && !(ohne || []).includes('--system-prompt-file')) args.push('--system-prompt-file', '"' + sysFile + '"');
  if (model && /^[a-z0-9.\-]+$/i.test(model)) args.push('--model', model);
  let child, killed = false, end = () => {};
  const promise = new Promise(resolve => {
    let text = '', buf = '', err = '', result = null, done = false, wartet = false;
    let wache, ablauf; const finish = v => { if (!done) { done = true; clearTimeout(wache); clearTimeout(ablauf); if (wartet) onWarten(''); resolve(v); } }; end = finish;
    const lebt = () => { clearTimeout(wache); if (!done) wache = setTimeout(() => { finish({ error: 'Claude hat sechs Minuten lang nicht geantwortet. Versuch es noch mal.' }); kill(); }, STILL); }; lebt();
    if (frist) ablauf = setTimeout(() => { finish({ error: 'Dieser Schritt hat zu lange gedauert.' }); kill(); }, frist); // feste Obergrenze, auch wenn noch etwas kommt
    // umgebung: Anmeldung auf dem Heimserver, geht nur an diesen einen Prozess
    try { child = spawn('claude ' + args.join(' '), { shell: true, cwd, windowsHide: true, detached: process.platform !== 'win32', env: Object.assign({}, process.env, SAUBER, { NoDefaultCurrentDirectoryInExePath: '1' }, effort ? { CLAUDE_CODE_EFFORT_LEVEL: effort } : {}, umgebung) }); }
    catch (e) { return finish({ error: 'Claude Code ließ sich nicht starten: ' + e.message }); }
    const line = l => {
      if (!l.trim()) return;
      let m; try { m = JSON.parse(l); } catch (e) { return; }
      // Selbstschutz: Claude Code nennt beim Start seine Werkzeuge. Die Liste muss leer sein, sonst könnte ein Text aus der Eingabe Befehle auslösen.
      if (m.type === 'system' && m.subtype === 'init' && !(Array.isArray(m.tools) && !m.tools.length)) { finish({ error: OFFEN }); return kill(); }
      if (m.type === 'system' && m.model && onModel) onModel(String(m.model));
      // Kommt Claude Code nicht durch, versucht es bis zu drei Minuten lang still weiter. Ab dem dritten Versuch soll man das sehen.
      if (m.type === 'system' && m.subtype === 'api_retry' && m.attempt >= 3 && onWarten) { wartet = true; onWarten(m.error_status ? 'last' : 'netz'); }
      if (wartet && m.type === 'stream_event') { wartet = false; onWarten(''); }
      if (m.type === 'stream_event' && m.event && m.event.delta && m.event.delta.type === 'text_delta' && !m.parent_tool_use_id) {
        text += m.event.delta.text; onText && onText(text);
      } else if (m.type === 'stream_event' && m.event && !text) { onThink && onThink(); // denkt noch: nur ein Lebenszeichen
      } else if (m.type === 'result') result = m;
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', d => { lebt(); buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => finish({ error: 'Claude Code ließ sich nicht starten: ' + e.message }));
    child.on('close', code => {
      line(buf);
      if (result && onNutzung) onNutzung(result); // Verbrauch laut Claude Code, nur fürs Messen
      if (killed) return finish({ error: 'Abgebrochen.', aborted: true });
      if (result && !result.is_error) return finish({ text: (typeof result.result === 'string' && result.result) || text });
      if (result && result.is_error) return finish({ error: klartext(result.result || 'Claude Code meldet einen Fehler (' + (result.subtype || code) + ').') });
      if (code === 0 && text) return finish({ text });
      if (/not recognized|not found|ENOENT|nicht erkannt|wurde nicht gefunden/i.test(err) || code === 127 || code === 9009)
        return finish({ error: 'Claude Code wurde nicht gefunden. Installier es, starte einmal „claude“ im Terminal und melde dich an.' });
      finish({ error: klartext(err.trim() || 'Claude Code hat sich mit Code ' + code + ' beendet.'), stderr: err });
    });
    child.stdin.on('error', () => {});
    // Mit Bildern: eine Nachricht als JSON-Zeile, sonst einfach der Text.
    child.stdin.end(pics ? JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: input }].concat(
      ...images.map(p => [{ type: 'text', text: p.label }, { type: 'image', source: { type: 'base64', media_type: p.type || 'image/jpeg', data: p.data } }])) } }) + '\n' : input, 'utf8');
  });
  const kill = () => {
    killed = true; end({ error: 'Abgebrochen.', aborted: true }); if (!child || !child.pid) return;
    if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {});
    else { const alle = s => { try { process.kill(-child.pid, s); } catch (e) {} }; alle('SIGTERM'); setTimeout(() => alle('SIGKILL'), 3000).unref(); } // die ganze Prozessgruppe, nicht nur die Shell davor
  };
  return { promise, kill };
}

// Kennt dieses Claude Code einen Schalter nicht, geht es ohne genau diesen noch einmal los. Die Werkzeugsperre fällt dabei nie weg.
function runClaude(opts) {
  let cur = once(opts), stopped = false; const ohne = [];
  const weiter = r => {
    const x = r.error && unbekannt(r.stderr);
    if (stopped || !x || ohne.includes(x) || ohne.length >= 5) return r;
    ohne.push(x); if (!schalter(ohne) || x === '--system-prompt-file') return { error: ALT };
    cur = once(Object.assign({}, opts, { ohne: ohne.slice() })); return cur.promise.then(weiter);
  };
  return { promise: cur.promise.then(weiter), kill: () => { stopped = true; cur.kill(); } };
}
module.exports = { runClaude, klartext, schalter, unbekannt, LOGIN };
