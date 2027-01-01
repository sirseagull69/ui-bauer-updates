/* Eigene Zertifikate für die verschlüsselten Adressen auf dem Server. Der Schlüssel dafür liegt bei den Daten und kommt so jede Nacht mit in die Sicherung. */
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {ENDUNG, SCHEMA, SERVER, SERVER_ADRESSE} from './lager.js';
export const HTTPS = SERVER && SCHEMA === 'https';
const BEI = '/daten/zertifikat', ZERT = '/zert', IP = /^\d+(\.\d+){3}$/.test(SERVER_ADRESSE) ? SERVER_ADRESSE : '';
export let wurzel = '', abdruck = '';
export function bereit(){
  if (!HTTPS) return;
  if (!fs.existsSync(ZERT)) throw new Error('Für https fehlt der Platz /zert. Starte mit server/start.sh.');
  fs.mkdirSync(BEI, {recursive:true, mode:0o700});
  /* Dieses Stammzertifikat gilt nur für Adressen im Heimnetz. Selbst wenn der Schlüssel in falsche Hände kommt, lässt sich damit keine Bank oder andere Website nachmachen */
  if (!fs.existsSync(BEI + '/wurzel.key') || !fs.existsSync(BEI + '/wurzel.crt')) execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-sha256', '-days', '3650', '-keyout', BEI + '/wurzel.key', '-out', BEI + '/wurzel.crt', '-subj', '/O=Heimserver/CN=Heimserver ' + ENDUNG,
    '-addext', 'keyUsage=critical,keyCertSign,cRLSign', '-addext', 'nameConstraints=critical,permitted;DNS:' + ENDUNG + ',permitted;IP:' + (IP || '127.0.0.1') + '/255.255.255.255'], {stdio:'pipe'});
  fs.chmodSync(BEI + '/wurzel.key', 0o600); wurzel = fs.readFileSync(BEI + '/wurzel.crt', 'utf8'); abdruck = new crypto.X509Certificate(wurzel).fingerprint256;
  /* Ein anderes Stammzertifikat als beim letzten Mal, zum Beispiel nach dem Zurückspielen? Dann alles davon Abgeleitete neu machen */
  const alt = ZERT + '/ca/wurzel.crt'; if (fs.existsSync(alt) && fs.readFileSync(alt, 'utf8') !== wurzel) fs.rmSync(ZERT + '/caddy', {recursive:true, force:true});
  fs.mkdirSync(ZERT + '/ca', {recursive:true, mode:0o700}); fs.mkdirSync(ZERT + '/offen', {recursive:true, mode:0o755});
  for (const n of ['wurzel.key', 'wurzel.crt']){ fs.copyFileSync(BEI + '/' + n, ZERT + '/ca/' + n); fs.chmodSync(ZERT + '/ca/' + n, 0o600); }
  fs.writeFileSync(ZERT + '/offen/heim.crt', wurzel, {mode:0o644}); fs.writeFileSync(ZERT + '/offen/abdruck.txt', abdruck + '\n', {mode:0o644});
}
/* Apps bekommen nur das öffentliche Zertifikat zu sehen, nie den Schlüssel daneben */
export const fuerApp = () => HTTPS ? ['--mount', 'type=volume,src=gnista-zertifikate,dst=/etc/heimserver,volume-subpath=offen,readonly', '-e', 'NODE_EXTRA_CA_CERTS=/etc/heimserver/heim.crt'] : [];
const SEITE = `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gerät vorbereiten</title><style>body{font:18px/1.55 system-ui,sans-serif;margin:0;background:#fff6ee;color:#3a1206}main{max-width:620px;margin:0 auto;padding:40px 20px 80px}h1{font-weight:380;letter-spacing:-.03em;font-size:38px;line-height:1.1}h2{margin-top:36px;font-size:22px}a.k{display:inline-block;background:#c93a05;color:#fff;padding:14px 26px;border-radius:99px;text-decoration:none;font-weight:600}li{margin:6px 0}code{word-break:break-all;font-size:14px}</style><main>
<h1>Dieses Gerät <b>vorbereiten</b></h1><p>Einmal je Gerät. Danach sind die Verbindungen zu deinem Heimserver verschlüsselt und ohne Warnung.</p><p><a class="k" href="/heimserver.crt">Zertifikat laden</a></p>
<h2>Windows</h2><ol><li>Die geladene Datei doppelt anklicken, dann „Zertifikat installieren“.</li><li>„Aktueller Benutzer“ wählen, dann „Weiter“.</li><li>„Alle Zertifikate in folgendem Speicher speichern“, auf „Durchsuchen“ klicken und „Vertrauenswürdige Stammzertifizierungsstellen“ wählen.</li><li>„Fertig stellen“. Windows zeigt einen Fingerabdruck und fragt nach, mit „Ja“ bestätigen.</li><li>Browser ganz schließen und neu öffnen.</li></ol>
<h2>iPhone und iPad</h2><ol><li>Diese Seite in Safari öffnen, Zertifikat laden, „Zulassen“ tippen.</li><li>Einstellungen, ganz oben „Profil geladen“, dann „Installieren“.</li><li>Einstellungen, Allgemein, Info, Zertifikatsvertrauenseinstellungen: „Heimserver“ einschalten.</li></ol>
<h2>Android</h2><ol><li>Oben das Zertifikat laden.</li><li>In den Einstellungen nach „CA-Zertifikat“ suchen, „Trotzdem installieren“ und die Datei wählen.</li><li>In den Einstellungen zum WLAN gehen, dein WLAN antippen und bearbeiten. Unter „Proxy“ auf „Automatische Konfiguration“ stellen und diese Adresse eintragen:<br><code>http://IP/handy.pac</code></li><li>Speichern und Chrome neu öffnen.</li></ol><p>Die Adresse sagt dem Handy, wo es Namen mit .ENDUNG findet. Alles andere läuft weiter wie vorher, und es gilt nur in diesem WLAN.</p><p>Die Namen der Menüs können je nach Gerät etwas anders sein.</p>
<h2>Ist es das richtige?</h2><p>Dieser Fingerabdruck muss derselbe sein, den start.sh auf dem Server zeigt. Ist er anders, brich ab.</p><p><code>ABDRUCK</code></p><p>Fertig? <a href="ZIEL">Weiter</a></p></main></html>`;
const antwort = (typ, body) => [{handler:'static_response', status_code:200, headers:{'Content-Type':[typ], 'Cache-Control':['no-store']}, body}];
/* Das trägt man am Handy im WLAN ein, siehe handy.js */
const WEG = `function FindProxyForURL(url, host){ return shExpMatch(host, '*.${ENDUNG}') ? 'PROXY ${SERVER_ADRESSE}:${process.env.HANDY_PORT || 8899}' : 'DIRECT'; }\n`;
/* Unverschlüsselt gibt es nur diese Anleitung, den Weg fürs Handy und das öffentliche Zertifikat, alles andere wird umgeleitet */
export function vorraum(ziel){
  const ohne = [ENDUNG, SERVER_ADRESSE, 'localhost'].filter(Boolean);
  return [{match:[{host:ohne, path:['/heimserver.crt']}], handle:antwort('application/x-x509-ca-cert', wurzel), terminal:true}, {match:[{host:ohne, path:['/geraet']}], handle:antwort('text/html; charset=utf-8', SEITE.replace('ABDRUCK', abdruck).replace('IP/', SERVER_ADRESSE + '/').replace('.ENDUNG', '.' + ENDUNG).replace('ZIEL', ziel)), terminal:true},
    {match:[{host:ohne, path:['/handy.pac']}], handle:antwort('application/x-ns-proxy-autoconfig', WEG), terminal:true},
    {match:[{host:ohne}], handle:[{handler:'static_response', status_code:302, headers:{Location:[ziel]}}], terminal:true}, {match:[{host:['*.' + ENDUNG, '*.daten.' + ENDUNG]}], handle:[{handler:'static_response', status_code:308, headers:{Location:['https://{http.request.host}{http.request.uri}']}}], terminal:true}];
}
