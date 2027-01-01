/* Der Weg fürs Handy, nur auf dem Server. Ein Handy kennt Namen wie ole.home.arpa nicht und lässt sich dafür auch nichts eintragen. Im WLAN trägt man stattdessen http://<Server>/handy.pac ein. Dann fragt es für genau diese Namen hier nach, alles andere geht wie immer direkt ins Internet.
   Läuft für sich allein und reicht nur verschlüsselte Verbindungen ungelesen an das Tor weiter. Woanders hin führt von hier kein Weg. */
import http from 'node:http';
import net from 'node:net';
const ENDUNG = process.env.ENDUNG, PORT = Number(process.env.HANDY_PORT), TOR = '/handy/tor.sock';
if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(ENDUNG || '') || !(PORT > 0)) throw new Error('ENDUNG oder HANDY_PORT fehlt');
const unser = h => h.length < 254 && /^[a-z0-9-]+(\.[a-z0-9-]+)*$/i.test(h) && h.toLowerCase().endsWith('.' + ENDUNG);
/* Nur Geräte aus dem eigenen Netz, falls am Router doch einmal etwas offen ist */
const zuhause = new net.BlockList(), HIER = process.env.SERVER_ADRESSE; for (const [n, b] of [...(net.isIPv4(HIER) ? [[HIER, 24]] : []), ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['100.64.0.0', 10], ['127.0.0.0', 8]]) zuhause.addSubnet(n, b);
const s = http.createServer((q, a) => {
  let u; try { u = new URL(q.url); } catch {}
  if (zuhause.check(q.socket.remoteAddress) && u?.protocol === 'http:' && unser(u.hostname)) return a.writeHead(308, {Location:'https://' + u.hostname + u.pathname + u.search}).end();
  a.writeHead(403, {'Content-Type':'text/plain; charset=utf-8'}).end('Hier geht es nur zu Adressen mit .' + ENDUNG);
});
s.on('connect', (q, k, kopf) => {
  k.on('error', () => k.destroy());
  const m = /^([^:]+):443$/.exec(q.url);
  if (!zuhause.check(k.remoteAddress) || !m || !unser(m[1])) return k.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
  const t = net.connect(TOR); let da = false;
  t.on('error', () => da ? k.destroy() : k.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'));
  t.on('connect', () => { da = true;
    /* Vorneweg sagt diese Zeile dem Tor, welches Gerät es wirklich ist */
    t.write(`PROXY TCP4 ${k.remoteAddress} ${k.localAddress} ${k.remotePort} ${k.localPort}\r\n`); if (kopf.length) t.write(kopf);
    k.write('HTTP/1.1 200 OK\r\n\r\n'); k.setTimeout(0); k.pipe(t).pipe(k); });
  k.on('close', () => t.destroy()); t.on('close', () => { if (da) k.destroySoon(); });
  /* Ein Handy, das eingeschlafen oder aus dem Haus ist, soll keine Verbindung offen halten */
  k.setKeepAlive(true, 60000); k.setNoDelay(true); t.setNoDelay(true);
});
s.maxConnections = 1000; s.listen(PORT, '0.0.0.0');
for (const n of ['SIGTERM', 'SIGINT']) process.on(n, () => process.exit(0));
