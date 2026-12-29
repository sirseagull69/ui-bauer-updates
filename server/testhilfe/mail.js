// Winziger Mailserver für Tests: nimmt Mails an und merkt sie sich. antwort(empfaenger) kann ablehnen.
const net = require('net');
module.exports = (antwort = () => 250) => new Promise(ok => {
  const mails = [], s = net.createServer(c => {
    let puffer = '', daten = null, an = [], von = ''; const sag = t => c.write(t + '\r\n'); sag('220 test'); c.on('error', () => {});
    c.on('data', d => { puffer += d.toString('utf8'); for (let i; (i = puffer.indexOf('\r\n')) >= 0;) { const z = puffer.slice(0, i); puffer = puffer.slice(i + 2);
      if (daten) { if (z === '.') { mails.push({ von, an, roh: daten.join('\n') }); daten = null; an = []; sag('250 ok'); } else daten.push(z.replace(/^\.\./, '.')); continue; }
      if (/^EHLO|^HELO/i.test(z)) sag('250 test'); else if (/^MAIL/i.test(z)) { von = z; sag('250 ok'); } else if (/^RCPT/i.test(z)) { const k = antwort(z); if (k === 250) an.push(z.match(/<(.*)>/)[1]); sag(k + ' x'); } else if (/^DATA/i.test(z)) { daten = []; sag('354 los'); } else if (/^QUIT/i.test(z)) { sag('221 tschuess'); c.end(); } else sag('250 ok');
    } });
  });
  s.listen(0, '127.0.0.1', () => ok({ mails, port: s.address().port, zu: () => s.close() }));
});
