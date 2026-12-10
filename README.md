# UI-Bauer

Beschreib eine Oberfläche, die App baut sie. Gebaut wird über das installierte Claude Code (`claude -p`), ein API-Schlüssel ist nicht nötig.

## Installieren
Unter **Releases** die neueste `UI-Bauer-Setup-x.y.z.exe` laden und ausführen. Windows warnt, weil die App nicht signiert ist: „Weitere Informationen“, dann „Trotzdem ausführen“.
Voraussetzung: Claude Code ist installiert und angemeldet (`claude -p "Sag Hallo"` im Terminal antwortet).

## Neue Version veröffentlichen
1. `version` in `package.json` erhöhen, z. B. auf `1.0.1`.
2. Committen, dann `git tag v1.0.1` und `git push --tags`.
3. GitHub baut den Installer und legt das Release an. Installierte Apps holen sich das Update selbst (Prüfung beim Start und alle 4 Stunden, oder in den Einstellungen „Nach Updates suchen“).

## Entwickeln
`npm install`, dann `npm start`. Lokal einen Installer bauen: `npm run dist` (nur unter Windows).

## Aufbau
- `index.html` Oberfläche (dieselbe Datei läuft auch als Artifact in Claude)
- `main.js` Fenster, Auto-Update
- `runner.js` ruft Claude Code auf und liest die Antwort als Stream
- `preload.js` Brücke zwischen Oberfläche und App
