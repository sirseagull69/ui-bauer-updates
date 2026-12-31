// Verbindung zum Container „pruefer“. Er hat gar kein Netz, gesprochen wird nur über eine Socket-Datei in einem gemeinsamen Ordner.
// Was von dort kommt, gilt als fremd: Dort lief Code aus gebauten Seiten. Übernommen werden nur bekannte Felder in bekannter Form.
const http = require('http');
const AUS = 'Die Prüfung ist gerade nicht erreichbar. Sie startet meist von selbst wieder, versuch es in einer Minute noch mal.', VOLL = 'Die Prüfung ist mitten in der Arbeit ausgefallen, wahrscheinlich war der Speicher zu knapp. Versuch es noch mal.';
const text = (x, n) => String(x == null ? '' : x).slice(0, n), zahl = x => Number.isFinite(x) ? x : 0, b64 = x => typeof x === 'string' && /^[A-Za-z0-9+/=]+$/.test(x) ? x : '';
const checksVon = c => { const aus = {}; for (const [k, v] of Object.entries(c && typeof c === 'object' ? c : {}).slice(0, 30)) { if (!/^[a-zA-Z]{1,30}$/.test(k)) continue; if (typeof v === 'number' || typeof v === 'boolean') aus[k] = v; else if (typeof v === 'string') aus[k] = text(v, 300); else if (v && typeof v === 'object' && !Array.isArray(v)) aus[k] = Object.fromEntries(Object.entries(v).filter(([a, w]) => /^[a-zA-Z0-9]{1,30}$/.test(a) && typeof w === 'number').slice(0, 30)); } return aus; };
const berichtVon = r => ({ score: Math.max(0, Math.min(100, zahl(r.score))), issues: (Array.isArray(r.issues) ? r.issues : []).slice(0, 60).map(i => Object.assign({ k: text(i.k, 20), text: text(i.text, 2000) }, i.hard ? { hard: true } : {})), shots: (Array.isArray(r.shots) ? r.shots : []).slice(0, 20).map(s => ({ kind: text(s.kind, 20), label: text(s.label, 80), data: b64(s.data) })).filter(s => s.data), checks: checksVon(r.checks) });

function createPruefer(socket) {
  function ruf(pfad, body, { signal, zeile, max = 60 * 1024 * 1024, frist = 5 * 60e3 } = {}) {
    return new Promise((ja, nein) => {
      let fertig = false, an = false; const ende = (f, x) => { if (fertig) return; fertig = true; clearTimeout(uhr); if (signal) signal.removeEventListener('abort', ab); f(x); };
      const q = http.request({ socketPath: socket, path: pfad, method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? {} : { 'content-length': Buffer.byteLength(body) } }, r => {
        an = true; let teile = [], n = 0, rest = '';
        r.on('data', d => { n += d.length; if (n > max) { q.destroy(); return ende(nein, { message: 'Die Prüfung hat zu viel geantwortet.' }); } if (!zeile) return teile.push(d); teile.push(d); if (d.includes(10)) { rest = Buffer.concat(teile).toString('utf8'); teile = []; const z = rest.split('\n'); const letzte = z.pop(); if (letzte) teile.push(Buffer.from(letzte)); for (const t of z) if (t) { let m; try { m = JSON.parse(t); } catch (e) { continue; } zeile(m); } } });
        r.on('end', () => ende(r.statusCode === 200 ? ja : nein, r.statusCode === 200 ? Buffer.concat(teile) : { message: 'Die Prüfung hat nicht geklappt.' })); r.on('error', () => ende(nein, { message: VOLL })); r.on('aborted', () => ende(nein, { message: VOLL }));
      });
      const ab = () => { q.destroy(); ende(nein, { message: 'Abgebrochen.', aborted: true }); }, uhr = setTimeout(() => { q.destroy(); ende(nein, { message: 'Die Prüfung hat zu lange gebraucht.' }); }, frist);
      q.on('error', () => ende(nein, { message: an ? VOLL : AUS, weg: !an })); if (signal) { if (signal.aborted) return ab(); signal.addEventListener('abort', ab); } q.end(body);
    });
  }
  async function inspect(html, signal, on = () => {}) {
    let r = null; await ruf('/pruefen', html, { signal, zeile: m => { if (m.r) r = m.r; else if (m.on && typeof m.on === 'object') on(Object.assign({}, m.on.doing ? { doing: text(m.on.doing, 120) } : {}, Array.isArray(m.on.punkt) ? { punkt: m.on.punkt.slice(0, 2).map(zahl) } : {})); } });
    if (!r) throw { message: VOLL }; return berichtVon(r);
  }
  const json = async (pfad, body, o) => JSON.parse((await ruf(pfad, body, o)).toString('utf8'));
  return {
    inspect, gesund: () => ruf('/gesund', undefined, { frist: 5000 }).then(() => true, () => false),
    stelle: async x => { const r = await json('/stelle', JSON.stringify(x), { frist: 30000 }); return b64(r.ganz) ? Object.assign({ ganz: r.ganz }, b64(r.nah) ? { nah: r.nah } : {}) : null; },
    klein: async roh => { const r = await json('/klein', roh, { frist: 30000 }); if (!b64(r.klein) || !b64(r.voll) || !(r.w > 0) || !(r.h > 0)) throw new Error('leer'); return { w: Math.round(r.w), h: Math.round(r.h), klein: r.klein, voll: r.voll }; }
  };
}
module.exports = { createPruefer, berichtVon };
