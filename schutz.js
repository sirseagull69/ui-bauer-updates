// Schutz des App-Fensters: was die Vorschau darf und wohin das Fenster wechseln darf.
const path = require('path'), { pathToFileURL } = require('url');

// Gebaute Seiten laufen in der Vorschau im Fenster der App. Sie dürfen nichts aus dem Netz laden und nichts dorthin schicken,
// auch nicht ins Heimnetz: Aus dem Fenster gehen nur die eigenen Dateien der App. Fotosuche und Updates haben eigene Sitzungen.
const TOT = { proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' };
const klar = u => { u = String(u); try { u = decodeURI(u); } catch (e) {} return u.toLowerCase(); }; // Leerzeichen und Umlaute im Pfad schreibt jeder etwas anders
function abschotten(wc) {
  const app0 = klar(pathToFileURL(__dirname).href) + '/';
  wc.session.webRequest.onBeforeRequest((d, cb) => { const u = klar(d.url); cb({ cancel: d.webContentsId != null && !(/^(data|blob|about|devtools|chrome-extension):/.test(u) || u.startsWith(app0)) }); });
  wc.session.setPermissionRequestHandler((w, p, cb, d) => cb(!!(d && d.isMainFrame))); // Kamera, Standort und Ähnliches nie für gebaute Seiten
  // WebRTC läuft an dieser Sperre vorbei: kein UDP, und alles Übrige an eine Adresse, an der niemand zuhört
  wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  return wc.session.setProxy(TOT).catch(() => {});
}

// Das Fenster zeigt nur die eigene Oberfläche. Jede andere Seite bekäme sonst die Brücke zur App.
const START = klar(pathToFileURL(path.join(__dirname, 'index.html')).href);
const eigene = url => klar(String(url).split(/[?#]/)[0]) === START;
module.exports = { abschotten, eigene };
