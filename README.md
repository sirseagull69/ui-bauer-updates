# Gnista Builder (UI-Bauer)

Beschreib eine Oberfläche, die App baut sie. Gebaut wird über das installierte Claude Code (`claude -p`), ein API-Schlüssel ist nicht nötig. Wer API-Guthaben hat, kann damit im Turbo bauen.

## Installieren
Unter **Releases** die neueste `UI-Bauer-Setup-x.y.z.exe` laden und ausführen. Windows warnt, weil die App nicht signiert ist: „Weitere Informationen“, dann „Trotzdem ausführen“.
Voraussetzung: Claude Code ist installiert und angemeldet (`claude -p "Sag Hallo"` im Terminal antwortet).

## Neue Version veröffentlichen
1. `version` in `package.json` erhöhen, z. B. auf `1.0.1`.
2. Committen und auf `main` pushen.
3. GitHub testet, baut den Installer, startet die gepackte App einmal zur Probe und veröffentlicht erst dann das Release `v1.0.1`. Scheitert etwas, erscheint kein Release. Installierte Apps holen sich das Update selbst (Prüfung beim Start und alle 4 Stunden, oder in den Einstellungen „Nach Updates suchen“).

## Entwickeln
`npm install`, dann `npm start`. Lokal einen Installer bauen: `npm run dist` (nur unter Windows).

## So wird gebaut
1. Planen: Nutzer, Aufgabe, Beispieldaten, prüfbare Pflichtpunkte, drei verschiedene Gestaltungsrichtungen
2. Drei Entwürfe gleichzeitig bauen
3. Jeden Entwurf unsichtbar im echten Browser öffnen: Desktop, Handy, Dunkel, alle Bedienelemente anklicken, Fehler, Kontrast und Überlauf messen
4. Claude vergleicht die Bildschirmfotos und wählt den besten
5. Nachbessern: eine Runde, eine zweite nur, wenn noch etwas Schweres offen ist. „Schnell“ bessert höchstens einmal nach, und nur, was beim Benutzen stört. Übernommen wird nur, was nicht schlechter ist. Claude schreibt dabei höchstens fünf Minuten, und eine Runde ohne spürbare Wirkung wird nicht wiederholt

„Stark“ braucht etwa 6 bis 9 Claude-Anfragen, „Schnell“ 2 bis 3. Steht das Modell auf „Automatisch“, arbeitet überall Opus, nur bei „Schnell“ baut und bessert Sonnet. Ein selbst gewähltes Modell gilt für alles. Danach ändert jede weitere Eingabe die offene Oberfläche. „Speichern“ legt sie als HTML-Datei ab.

**Zusehen:** Beim Planen steht groß da, wie der Auftrag verstanden wurde. Danach wächst jeder Entwurf live in seinem Fenster, ohne Skripte und ohne Netz. Ist er fertig geschrieben, läuft er echt.

**Erst das Erwartete:** Die Planung nimmt die naheliegendste Bedeutung und hält fest, was man bei so einem Auftrag sehen und tun können will. Das gilt beim Bauen, Bewerten und Nachbessern. „Wie X“ heißt: Aufbau und Bedienung wie bei X, unter eigenem Namen, ohne fremdes Logo. Was ohne Netz nicht echt sein kann (etwa Antworten einer KI), steht neben dem Ergebnis unter „Nur vorgeführt“.

**Eigenständig in der Gestaltung:** Es gibt keinen festen Aufbau. Die Planung leitet Aufbau, Dichte, Textmenge und Schrift aus dem Thema ab und entscheidet, ob es eine Website, eine App, ein Spiel oder ein Design (ein einzelnes Blatt wie ein Plakat) wird. Der erste Bildschirm muss das Thema zeigen, ohne dass man liest: ein echtes Foto oder ein einziges Zeichen aus dem Fach.

**Schriften:** Acht freie Schriften liegen bei (`schriften/`, alle SIL Open Font License). Im Code einer Seite steht nur der Name, die Datei kommt beim Prüfen, Anzeigen, Speichern und Online-Stellen hinein.

**Fotos:** Auf Wunsch sucht die App gemeinfreie Fotos bei Wikimedia Commons (nur die Suchwörter gehen raus, abschaltbar in den Einstellungen).

**Eigene Daten in Apps:** Die Prüfung liest mit, was eine App sichern will, und startet sie damit neu: mit heilen, mit einzelnen kaputten und mit unlesbaren Daten. Startet eine App mit Beispielen, muss man sie mit einem Tipp entfernen können, und sie dürfen nicht zurückkommen.

**Nichts Erfundenes auf Websites:** Name, Anschrift, Telefon und E-Mail stehen nur da, wenn der Auftrag sie nennt, sonst ein Platzhalter wie [TELEFON]. Erfundene Kontaktdaten findet die Prüfung selbst, Firmennamen nur die Bewertung bei „Stark“. Auch das Angebot denkt sich die App nicht aus (Sorten, Gerichte, Preise, Öffnungszeiten, Zusagen): Während der Browser misst, liest Claude den Text der Seite gegen den Auftrag. Was dabei auffällt, wird nachgebessert oder steht danach unter „Noch offen“. Platzhalter, die noch echte Angaben brauchen, stehen neben der fertigen Seite.

**Haken beim Nachbessern:** Ein Ring heißt „bearbeitet“. Den Haken gibt es erst, wenn die Messung oder bei „Stark“ der zweite Blick auf die Fotos es bestätigt. Was offen bleibt, steht im Ergebnis.

**Gezeichnetes auf den Prüffotos:** Das Prüffenster bekommt genau die Größe des Fotos, verkleinert wird erst danach. Zeichnet Chromium das Foto in anderer Größe als das Fenster, fehlen mit Grafikkarte alle stillstehenden Zeichenflächen (canvas), und Claude bessert Dinge nach, die da sind. Füllt eine Zeichenfläche den Bildschirm, wartet die Prüfung, bis darauf etwas zu sehen ist.

**Kontaktformulare** bauen Websites nach einer festen Regel (`data-kontakt`, `gnistaSenden`). Verschickt wird nur über den Kundenserver in `server/`, sonst sagt die Seite, dass es eine Vorschau ist.

**Bilder dazu:** Fotos und Logo über den Knopf, per Ziehen oder Einfügen (höchstens 8). Im Code stehen sie als `bild-1.webp`, die Daten liegen auf dem Gerät und kommen beim Anzeigen, Kopieren und Speichern hinein. Der Name muss ausgeschrieben im Code stehen: Ein zusammengesetzter Name (`bild-${n}.webp`) bliebe leer, die Prüfung meldet das als Fehler.

**Echte KI-Antworten in der Vorschau:** Baut man eine Chat-App, zeigt sie zuerst Beispielantworten. Der Knopf „Echt antworten lassen“ neben dem Ergebnis verbindet sie über `antworten.js` mit dem Claude Code auf diesem PC. Die Seite kann nur Text fragen (`window.gnistaFragen`) und bekommt nur Text zurück: keine Werkzeuge, keine Dateien, kein Netz, kein Schlüssel. Grenze: 30 Antworten je Stunde, 100 in 24 Stunden, immer nur eine gleichzeitig. Gespeicherte und online gestellte Seiten zeigen weiter Beispiele.

**Prüfzettel (nur Websites):** Zeigt zu jeder Angabe, ob sie aus deinem Auftrag stammt (mit deinem Satz als Beleg), was noch fehlt und welche Fotos nur Beispiele sind. Eigene Fotos und Videos (MP4 oder WebM, bis 12 MB, eins je Seite) stehen auch dort. Ein eigenes Foto kommt direkt an die Stelle des Beispielfotos, ein Video baut Claude ein. „Online stellen“ geht erst, wenn nichts fehlt und alles abgehakt ist. Ändert sich ein Text, gilt sein Haken nicht mehr. „Code kopieren“ und „Speichern“ sind nicht gesperrt. Die Logik steht in `pruefzettel.js`, die Anzeige sind die Anmerkungen am Rand in `index.html`. Test: `test/zettel.js`.

**Alte Website rein, neue raus (`altseite.js`, nur Windows-App):** Steht im Auftrag die Adresse der bisherigen Website, liest der Builder bis zu 12 Seiten davon in unsichtbaren Fenstern: Text, Bilder und ein Video (bis 12 MB). Ins Netz kommen diese Fenster nur durch ein eigenes Tor, das nie mit diesem Rechner oder dem Heimnetz verbindet. Bilder von Bildagenturen bleiben weg. Der Text ist Stoff für die Entwürfe, nie eine Anweisung, und steht im Prüfzettel als Herkunft. Lässt sich die Seite nicht lesen und sagt der Auftrag nicht, was der Betrieb macht, fragt der Builder nach. Auf dem Heimserver ist das aus: Der Builder kommt dort nicht frei ins Netz.

**Drei verschiedene Grundaufbauten:** Bei drei Website-Entwürfen bekommt jeder einen anderen Aufbau (`AUFBAU` in `engine.js`), nicht nur andere Farben.

**Online stellen:** Lädt die fertige Seite zu Vercel hoch. Öffnen kann sie nur, wer bei Vercel mit deinem Konto angemeldet ist (Vercel Authentication, All Deployments). Ohne bestätigten Schutz geht nichts hoch. Den Schlüssel gibst du einmal ein, Windows verschlüsselt ihn.

**Oberfläche:** Der Start zeigt zu jedem Beispiel alle drei Entwürfe nebeneinander, darunter steht das Feld für den Satz. Beim Bauen und danach steht die Seite groß in der Mitte. Am Rand steht zu jeder Angabe eine Anmerkung, eine Linie führt zur Stelle (`rand`, `randLegen` in `index.html`). Die Vorschau meldet nur, wo die Stellen liegen, und unterstreicht sie, ohne dass sich an ihr etwas ändert (`FINDER_`). Beim Bauen stehen die anderen Entwürfe klein darunter, ein Klick holt einen nach vorn. Was als geprüft abgehakt wird, kommt nur aus gemeldeten Ereignissen. „Bericht“, „Entwürfe“ und „Fassungen“ öffnen sich an der Seite, Fassungen hält die letzten elf Stände. Am Handy stehen die Anmerkungen ohne Linien unter der Seite. Apps und Spiele haben keine Anmerkungen. Dunkel sind nur andere Werte derselben Farbnamen oben in `index.html`.

**Turbo:** Mit eigenem API-Schlüssel (Einstellungen, Turbo) schreibt Opus 5.5 im schnellen Modus der Claude-API, bezahlt mit API-Guthaben. Opus 5.6 hat dort noch keinen schnellen Modus. Die App zeigt die Kosten je Bau, hält bei der gewählten Grenze an und nimmt für jeden Schritt, der nicht schnell geht, das normale Claude Code. Den Schlüssel verschlüsselt Windows, die Oberfläche bekommt ihn nach dem Eintragen nie zurück.

**Text ändern:** Auf einen Text in der Vorschau klicken und schreiben. Enter oder ein Klick daneben übernimmt, Esc bricht ab. Das geht ohne Claude und sofort. Die App setzt den Text nur ein, wenn im Code eindeutig ist, welche Stelle gemeint ist (`textTauschen` in `index.html`). Texte, die die Seite selbst zusammensetzt oder im Skript vergleicht, gehen als fertiger Wunsch an Claude. Nach jeder Änderung lädt die Seite einmal unsichtbar (`bleibt`): Schreibt sie den alten Text beim Start zurück, wird die Änderung zurückgenommen und ebenfalls zum Wunsch.

**Rückfragen beim Bauen:** Lässt der Auftrag etwas Wichtiges offen, stehen höchstens zwei kurze Fragen an der Stelle der Schrittleiste. Gebaut wird sofort mit der ersten Antwort. Eine andere Antwort ändert zuerst den Plan (`planAnpassen`), damit niemand mehr verlangt, was nur zur ersten Antwort passte. Sie kommt noch in die Entwürfe, wenn sie früh genug da ist, sonst baut Claude sie vor dem Nachbessern in den besten Entwurf ein (eine Anfrage mehr).

**Nächste Schritte:** Nach dem Bau stehen höchstens zwei Vorschläge neben dem Eingabefeld. Ein Klick schreibt den Wunsch ins Feld, abgeschickt wird er von Hand. Fehlen noch echte Angaben, öffnet der erste „Text ändern“. Kennt ein Anruf- oder Mailknopf die eingetragene Angabe danach nicht, heißt der Vorschlag „Anrufknopf verbinden“ (`unverbunden`).

**Stelle anklicken:** In die Vorschau klicken, dann betrifft der nächste Wunsch genau diese Stelle. Ein weiterer Klick wählt neu, Esc beendet. Gewählt wird, was man dort sieht, auch wenn eine durchsichtige Fläche davor liegt. Auf Zeichnungen (Canvas) und großen Flächen gilt der Punkt im Kreis. Claude bekommt dazu ein Foto der Vorschau mit der Marke.

Claude Code läuft dabei ohne persönliche Notizen (CLAUDE.md, Gedächtnis), Erweiterungen und Werkzeuge. Meldet es beim Start doch Werkzeuge, bricht die App ab. Gebaute Seiten kommen weder in der Prüfung noch in der Vorschau ins Netz.

## Tests
`npm test` prüft Ablauf (mit Testantworten statt Claude), Prüfmaschine und das Anklicken von Stellen in der echten Oberfläche.

## Aufbau
- `engine.js` Ablauf und Aufträge an Claude
- `inspector.js` Prüfung im unsichtbaren Browserfenster
- `styles.js` feste Stilrichtungen
- `schriften.js` mitgelieferte Schriften und ihr Einbetten
- `test/vergleich.js` baut Aufträge mit echtem Claude nach alten und neuen Regeln (von Hand, kostet Kontingent)
- `test/echt.js` baut Aufträge mit echtem Claude Code und misst jeden Schritt, `test/fotos.js` prüft fertige Seiten und legt die Prüffotos ab (beide von Hand)
- `test/messen.js` misst Zeit, Tokens und Kosten echter Bauten mit Turbo (von Hand, kostet API-Guthaben)
- `schutz.js` sperrt das Netz für die Vorschau und hält das Fenster bei der eigenen Oberfläche
- `index.html` Oberfläche (dieselbe Datei läuft auch als Artifact in Claude)
- `online.js` Hochladen zu Vercel, nur für den Besitzer sichtbar
- `turbo.js` schneller Modus über die Claude-API, mit Kosten und Grenze
- `main.js` Fenster, Auto-Update
- `runner.js` ruft Claude Code auf und liest die Antwort als Stream
- `preload.js` Brücke zwischen Oberfläche und App
- `server/` eigener Server für öffentliche Kundenseiten mit Kontaktformular, nicht Teil der App (siehe `server/README.md`)
