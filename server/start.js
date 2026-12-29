// Startet den Server mit den Einstellungen aus der Umgebung (siehe .env.beispiel)
const nodemailer = require('nodemailer'), { createServer } = require('./server');
const e = process.env, fehlt = ['BASIS', 'VERWALTUNG_SCHLUESSEL', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'ABSENDER', 'HOSTING', 'BETREIBER_MAIL'].filter(k => !e[k]);
if (fehlt.length) { console.error('In der Datei .env fehlt: ' + fehlt.join(', ')); process.exit(1); }
const port = Number(e.SMTP_PORT) || 465;
// Der Weg zum Mailserver ist immer verschlüsselt: 465 von Anfang an, sonst Pflicht zu STARTTLS
const transport = nodemailer.createTransport({ host: e.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465, auth: { user: e.SMTP_USER, pass: e.SMTP_PASS }, connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 60000 });
const { server } = createServer({ ordner: e.DATEN || './daten', basis: e.BASIS.trim().toLowerCase(), schluessel: e.VERWALTUNG_SCHLUESSEL, transport, absender: e.ABSENDER.trim(), ipKopf: (e.IP_KOPF || 'x-forwarded-for').toLowerCase(), hosting: e.HOSTING || '', dienste: e.DIENSTE || '', betreiberMail: (e.BETREIBER_MAIL || '').trim() });
server.listen(Number(e.PORT) || 8080, () => console.log('Läuft. Verwaltung: https://verwaltung.' + e.BASIS));
transport.verify().then(() => console.log('Mailversand ist bereit.'), x => console.error('Mailversand klappt noch nicht: ' + (x.code || 'unbekannt')));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); });
