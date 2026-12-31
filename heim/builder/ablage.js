// Dateien so schreiben, dass nie eine halbe liegen bleibt, und Schlüssel verschlüsselt ablegen.
// Unter Windows macht das der Benutzerschutz von Windows (safeStorage). Den gibt es hier nicht: Der Hauptschlüssel liegt in einer
// eigenen Datei im Ordner „geheim“, den nur dieser Dienst liest. Das schützt Sicherungen und Kopien der Daten, nicht vor dem Verwalter der Maschine.
const fs = require('fs'), path = require('path'), { randomBytes, createCipheriv, createDecipheriv } = require('crypto');

function schreiben(datei, inhalt, mode = 0o600) {
  const neu = datei + '.' + randomBytes(4).toString('hex') + '.neu';
  try { const f = fs.openSync(neu, 'wx', mode); try { fs.writeFileSync(f, inhalt); fs.fsyncSync(f); } finally { fs.closeSync(f); } fs.renameSync(neu, datei); }
  finally { fs.rmSync(neu, { force: true }); }
}
const lesen = datei => { try { return JSON.parse(fs.readFileSync(datei, 'utf8')); } catch (e) { return null; } };

function hauptschluessel(ordner) {
  const datei = path.join(ordner, 'haupt.schluessel');
  if (!fs.existsSync(datei)) schreiben(datei, randomBytes(32).toString('hex'));
  const k = Buffer.from(fs.readFileSync(datei, 'utf8').trim(), 'hex');
  if (k.length !== 32) throw new Error('Die Datei haupt.schluessel ist beschädigt. Bitte aus der Schlüssel-Sicherung zurückholen.');
  return k;
}
// Gleiche Form wie ablage() in main.js: laden() und sichern(x), null löscht
function geheim(ordner, name) {
  const datei = path.join(ordner, name + '.geheim'), key = hauptschluessel(ordner);
  return {
    laden() { try { const b = fs.readFileSync(datei), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAAD(Buffer.from(name)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')); } catch (e) { return null; } },
    sichern(x) { if (!x) return fs.rmSync(datei, { force: true }); const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv); c.setAAD(Buffer.from(name)); const t = Buffer.concat([c.update(JSON.stringify(x), 'utf8'), c.final()]); schreiben(datei, Buffer.concat([iv, c.getAuthTag(), t])); }
  };
}
module.exports = { schreiben, lesen, geheim };
