// Mitgelieferte freie Schriften (alle SIL Open Font License 1.1). Im Code der Seite steht nur der Name,
// die Datei kommt erst zum Prüfen, Anzeigen und Speichern hinein. Kennt kein Electron.
const fs = require('fs'), path = require('path');
const SCHRIFTEN = [
  { name: 'Fraunces', datei: 'fraunces.woff2', gewicht: '100 900', art: 'weiche, eigenwillige Serife für Schlagzeilen', ersatz: 'Georgia, serif' },
  { name: 'Instrument Serif', datei: 'instrument-serif.woff2', gewicht: '400', art: 'schmale, elegante Serife, nur groß und nur normal', ersatz: 'Georgia, serif' },
  { name: 'Newsreader', datei: 'newsreader.woff2', gewicht: '200 800', art: 'ruhige Leseserife für längeren Text', ersatz: 'Georgia, serif' },
  { name: 'Bricolage Grotesque', datei: 'bricolage-grotesque.woff2', gewicht: '200 800', art: 'kantige Grotesk mit Charakter', ersatz: 'system-ui, sans-serif' },
  { name: 'Space Grotesk', datei: 'space-grotesk.woff2', gewicht: '300 700', art: 'technische, klare Grotesk', ersatz: 'system-ui, sans-serif' },
  { name: 'Archivo', datei: 'archivo.woff2', gewicht: '100 900', art: 'kräftige Plakat-Grotesk, auch sehr fett', ersatz: 'system-ui, sans-serif' },
  { name: 'Unbounded', datei: 'unbounded.woff2', gewicht: '200 900', art: 'breite, runde Auszeichnungsschrift, nur für wenige große Wörter', ersatz: 'system-ui, sans-serif' },
  { name: 'JetBrains Mono', datei: 'jetbrains-mono.woff2', gewicht: '100 800', art: 'Festbreite für Zahlen, Code und Technik', ersatz: 'Consolas, monospace' },
  // Nur wenn ein Auftrag sie beim Namen nennt (Gnista Look), steht nicht in der Auswahlliste
  { name: 'Google Sans Flex', datei: '../fonts/gsf.woff2', gewicht: '1 1000', versteckt: true }
];
const liste = () => SCHRIFTEN.filter(s => !s.versteckt).map(s => `"${s.name}" (${s.art}; Gewichte ${s.gewicht.replace(' ', ' bis ')}; Ersatz dahinter: ${s.ersatz})`).join('\n- ');
const cache = {};
const laden = s => cache[s.datei] || (cache[s.datei] = fs.readFileSync(path.join(__dirname, 'schriften', s.datei)).toString('base64'));
// Für die Oberfläche: alle Schriften mit Daten. Dort steckt dieselbe Einbett-Regel wie hier.
const daten = () => SCHRIFTEN.map(s => ({ name: s.name, gewicht: s.gewicht, data: laden(s) }));
// Der Name darf mit oder ohne Anführungszeichen stehen, in font, font-family oder einer Variablen.
// Setzt für jede benutzte Schrift ein @font-face mit den Daten ein. Was nicht vorkommt, bleibt draußen.
function einbetten(html) {
  html = String(html || ''); if (html.includes('data-gnista-schrift')) return html;
  const css = SCHRIFTEN.filter(s => new RegExp('(?:font(?:-family)?|--[\\w-]+)\\s*:(?:[^;}]*[\\s,"\'])?' + s.name + '[\\s,;"\'}!]', 'i').test(html)).map(s => `@font-face{font-family:"${s.name}";src:url(data:font/woff2;base64,${laden(s)}) format("woff2");font-weight:${s.gewicht};font-display:block}`).join('');
  return css ? html.replace(/<head(\s[^>]*)?>/i, m => m + '<style data-gnista-schrift>' + css + '</style>') : html;
}
module.exports = { SCHRIFTEN, liste, einbetten, daten };
