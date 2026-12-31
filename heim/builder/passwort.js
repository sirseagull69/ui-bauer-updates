// Legt das Passwort fest. Es kommt über die Eingabe, nie als Argument: Argumente stehen in der Prozessliste.
const { passwortSetzen } = require('./anmeldung');
let t = ''; process.stdin.setEncoding('utf8').on('data', d => { t += d; }).on('end', () => passwortSetzen(process.env.GEHEIM || '/geheim', t.replace(/\r?\n$/, '')).then(() => console.log('Passwort gespeichert. Alle Geräte melden sich neu an.'), e => { console.error(e.message); process.exit(1); }));
