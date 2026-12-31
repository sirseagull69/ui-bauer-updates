// Die Tür: der einzige Weg in den Container „builder“ hinein und aus ihm heraus.
// Hinein: reicht den Anschluss 8480 durch. Hinaus: nur zu den Adressen auf der Liste, nie ins Heimnetz.
const net = require('net'), http = require('http'), dns = require('dns').promises;
const LISTE = [/^api\.anthropic\.com$/, /^(commons|upload|thumb)\.wikimedia\.org$/, /^api\.vercel\.com$/, /^[a-z0-9-]+\.vercel\.app$/];
// Zwei Listen: In einer gemeinsamen träfe die Regel für ::ffff:0:0 jede IPv4-Adresse
const PRIVAT = new net.BlockList(), PRIVAT6 = new net.BlockList(); [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]].forEach(([a, n]) => PRIVAT.addSubnet(a, n)); [['::', 127], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]].forEach(([a, n]) => PRIVAT6.addSubnet(a, n, 'ipv6'));
const privat = ip => !net.isIP(ip) || (net.isIPv6(ip) ? PRIVAT6.check(ip, 'ipv6') : PRIVAT.check(ip));

function createTuer({ aufloesen = h => dns.lookup(h).then(r => r.address), liste = LISTE } = {}) {
  // Liefert die Adresse, zu der verbunden werden darf, oder null
  async function ziel(host, port) {
    host = String(host).toLowerCase().replace(/^\[|\]$/g, '');
    if (port !== 443 || !liste.some(r => r.test(host))) return null; const ip = await aufloesen(host).catch(() => null); return ip && !privat(ip) ? ip : null; // auch ein erlaubter Name darf nicht ins Heimnetz zeigen
  }
  const nein = (s, was) => { console.log('Gesperrt: ' + String(was).replace(/[^\w.:\[\]-]/g, '?').slice(0, 100)); s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); };
  const s = http.createServer((q, a) => { a.writeHead(403); a.end(); }); // unverschlüsselt geht nichts hinaus
  s.on('connect', async (q, sock, kopf) => { sock.on('error', () => {}); const m = /^(\[[0-9a-f:]+\]|[^:]+):(\d+)$/i.exec(q.url), ip = m && await ziel(m[1], Number(m[2])); if (!ip) return nein(sock, q.url);
    const w = net.connect(Number(m[2]), ip, () => { sock.write('HTTP/1.1 200 OK\r\n\r\n'); if (kopf.length) w.write(kopf); w.pipe(sock); sock.pipe(w); }); w.on('error', () => sock.destroy()); sock.on('close', () => w.destroy()); w.on('close', () => sock.destroy()); });
  s.on('clientError', (e, sock) => sock.destroy()); return { server: s, ziel };
}
const herein = (host, port) => net.createServer(a => { const b = net.connect(port, host); a.pipe(b); b.pipe(a); a.on('error', () => b.destroy()); b.on('error', () => a.destroy()); a.on('close', () => b.destroy()); b.on('close', () => a.destroy()); });
module.exports = { createTuer, herein, privat };
if (require.main === module) { createTuer().server.listen(3128, () => console.log('Tür offen.')); herein('builder', 8480).listen(8480); }
