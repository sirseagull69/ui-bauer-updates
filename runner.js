// Startet das installierte Claude Code ohne Oberfläche (claude -p) und liest die Antwort als Stream.
const { spawn, execFile } = require('child_process');

const SAFE = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages'];
const FULL = SAFE.concat(['--max-turns', '1', '--no-session-persistence', '--strict-mcp-config', '--disable-slash-commands', '--disallowedTools', '"*"']);

const LOGIN = 'Deine Anmeldung bei Claude Code ist abgelaufen. Öffne die PowerShell, gib „claude.cmd auth login“ ein und melde dich im Browser an. Danach einfach noch mal bauen.';

// Ohne persönliche Notizen (CLAUDE.md, Gedächtnis), Erweiterungen und Hooks: nichts Privates soll in gebauten Seiten landen
const SAUBER = { CLAUDE_CODE_SAFE_MODE: '1', CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' };

function once({ input, images, model, sysFile, cwd, onText, onThink, onModel, minimal }) {
  const args = (minimal ? SAFE : FULL).slice();
  const pics = images && images.length;
  if (pics) args.push('--input-format', 'stream-json');
  if (sysFile && !minimal) args.push('--system-prompt-file', '"' + sysFile + '"');
  if (model && /^[a-z0-9.\-]+$/i.test(model)) args.push('--model', model);
  let child, killed = false, end = () => {};
  const promise = new Promise(resolve => {
    let text = '', buf = '', err = '', result = null, done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } }; end = finish;
    try { child = spawn('claude ' + args.join(' '), { shell: true, cwd, windowsHide: true, env: Object.assign({}, process.env, SAUBER) }); }
    catch (e) { return finish({ error: 'Claude Code ließ sich nicht starten: ' + e.message }); }
    const line = l => {
      if (!l.trim()) return;
      let m; try { m = JSON.parse(l); } catch (e) { return; }
      if (m.type === 'system' && m.model && onModel) onModel(String(m.model));
      if (m.type === 'stream_event' && m.event && m.event.delta && m.event.delta.type === 'text_delta' && !m.parent_tool_use_id) {
        text += m.event.delta.text; onText && onText(text);
      } else if (m.type === 'stream_event' && m.event && !text) { onThink && onThink(); // denkt noch: nur ein Lebenszeichen
      } else if (m.type === 'result') result = m;
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => finish({ error: 'Claude Code ließ sich nicht starten: ' + e.message }));
    child.on('close', code => {
      line(buf);
      if (killed) return finish({ error: 'Abgebrochen.', aborted: true });
      if (result && !result.is_error) return finish({ text: (typeof result.result === 'string' && result.result) || text });
      if (result && result.is_error && /authenticat|auth login|log ?in|invalid api key/i.test(String(result.result))) return finish({ error: LOGIN });
      if (result && result.is_error) return finish({ error: String(result.result || result.subtype || 'Claude Code meldet einen Fehler.').slice(0, 400) });
      if (code === 0 && text) return finish({ text });
      if (/not recognized|not found|ENOENT|nicht erkannt|wurde nicht gefunden/i.test(err) || code === 127 || code === 9009)
        return finish({ error: 'Claude Code wurde nicht gefunden. Installier es, starte einmal „claude“ im Terminal und melde dich an.' });
      finish({ error: (err.trim() || 'Claude Code hat sich mit Code ' + code + ' beendet.').slice(0, 400), stderr: err });
    });
    child.stdin.on('error', () => {});
    // Mit Bildern: eine Nachricht als JSON-Zeile, sonst einfach der Text.
    child.stdin.end(pics ? JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: input }].concat(
      ...images.map(p => [{ type: 'text', text: p.label }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.data } }])) } }) + '\n' : input, 'utf8');
  });
  const kill = () => {
    killed = true; end({ error: 'Abgebrochen.', aborted: true }); if (!child || !child.pid) return;
    if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {});
    else { try { child.kill('SIGTERM'); } catch (e) {} }
  };
  return { promise, kill };
}

// Ältere Claude-Code-Versionen kennen nicht alle Schalter: dann noch einmal mit dem Nötigsten.
function runClaude(opts) {
  let cur = once(opts), stopped = false;
  const promise = cur.promise.then(r => {
    if (!stopped && r.error && /unknown option|unknown argument|unrecognized/i.test(r.stderr || '')) { cur = once(Object.assign({}, opts, { minimal: true })); return cur.promise; }
    return r;
  });
  return { promise, kill: () => { stopped = true; cur.kill(); } };
}
module.exports = { runClaude };
