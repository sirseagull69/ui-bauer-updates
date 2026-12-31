// Startet Prüfer und Builder für die Tests, mit Schein-Claude und eigenen Ordnern
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const W = path.join(__dirname, '..', '..'), warte = ms => new Promise(r => setTimeout(r, ms));
async function start({ port = 18480, ms = 60, env = {}, pruefer = true, basis } = {}) {
  const T = basis || fs.mkdtempSync(path.join(os.tmpdir(), 'heim-')), socket = path.join(T, 'v', 'p.sock'), kinder = [], p = n => path.join(T, n); fs.mkdirSync(p('v'), { recursive: true }); fs.mkdirSync(p('geheim'), { recursive: true });
  if (!basis) { await require('../builder/anmeldung').passwortSetzen(p('geheim'), 'ein-gutes-passwort'); fs.writeFileSync(p('geheim/claude.json'), JSON.stringify({ token: 'sk-ant-oat01-geheimer-testwert', seit: Date.now() })); }
  const los = (cmd, args, e) => { const k = spawn(cmd, args, { cwd: W, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, e) }); k.aus = ''; for (const s of [k.stdout, k.stderr]) s.on('data', d => { k.aus += d; }); kinder.push(k); return k; };
  if (pruefer) los('xvfb-run', ['-a', path.join(W, 'node_modules/.bin/electron'), '--no-sandbox', 'heim/pruefer/main.js'], { PRUEFER_SOCKET: socket, NODE_OPTIONS: '' });
  const b = los('node', ['heim/builder/server.js'], Object.assign({ PATH: path.join(__dirname, 'schein') + ':' + process.env.PATH, SCHEIN_MS: String(ms), SCHEIN_LOG: p('schein.log'), PORT: String(port), ADRESSE: 'http://localhost:' + port, VORSCHAU: 'http://127.0.0.1:' + port, DATEN: p('daten'), GEHEIM: p('geheim'), ARBEIT: p('arbeit'), PRUEFER_SOCKET: socket, SICHERUNG_VERLAUF: p('sv'), SICHERUNG_SCHLUESSEL: p('ss') }, env));
  for (let i = 0; i < 100 && !(b.aus.includes('bereit') && (!pruefer || fs.existsSync(socket))); i++) { if (b.exitCode !== null) throw new Error(b.aus); await warte(150); }
  const stop = k => { try { process.kill(-k.pid, 'SIGTERM'); } catch (e) {} };
  return { T, port, url: 'http://localhost:' + port, builder: b, kinder, aus: () => kinder.map(k => k.aus).join('\n').split('\n').filter(z => z && !/dbus|persistent_cache/.test(z)).join('\n'), stopBuilder: async () => { stop(b); await warte(800); }, ende: async () => { kinder.forEach(stop); await warte(300); kinder.forEach(k => { try { process.kill(-k.pid, 'SIGKILL'); } catch (e) {} }); if (!basis) fs.rmSync(T, { recursive: true, force: true }); } };
}
module.exports = { start, warte, W };
