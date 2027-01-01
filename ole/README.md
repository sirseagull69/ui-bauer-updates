# Ole und Valv

Ole baut Websites und Apps und stellt sie online. Valv legt Datenbanken, Logins und Dateien dafür ab. Beides läuft auf dem eigenen Server im Heimnetz.

- Dieser Ordner gehört nicht zum Gnista Builder und hat eigene Nummern (`server/fassung.txt`). Der Builder benutzt nichts hieraus.
- Der Server holt sich neue Fassungen nachts selbst von `main` (`server/ole-auto.sh`). Was hier liegt, wird also eingespielt.
- Es zählt nur, was unterschrieben ist: `server/siegel` ist die Liste aller Dateien mit Prüfsummen, `server/siegel.sig` die Unterschrift. Darum hier nichts von Hand ändern, sonst lehnt der Server den ganzen Ordner ab.
- Keine Schlüssel, keine `.env`, keine Daten.
