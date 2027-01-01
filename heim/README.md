# Gnista Builder auf dem Heimserver

Derselbe Builder wie in der Windows-App, nur im Browser: am PC und am Handy, mit einem gemeinsamen Verlauf. Er läuft in Docker auf deiner Debian-Maschine und ist nur für dich und nur im Heimnetz gedacht. Mit `server/` (dem Server für Kundenseiten) hat dieser Ordner nichts zu tun.

## Einrichten

Alles auf der Debian-Maschine eingeben, zum Beispiel über `ssh`. Passwörter und Schlüssel tippst du nur dort ein, nie in einen Chat.

1. **Holen:** `git clone https://github.com/sirseagull69/ui-bauer-updates.git gnista-builder`, dann `cd gnista-builder/heim`
2. **Aufsetzen:** `./heim.sh einrichten`. Das baut die Container und fragt nach einem neuen Passwort für den Builder.
3. **Claude verbinden:** `./heim.sh claude`. Du meldest dich im Browser bei Claude an, danach fragt das Skript den Schlüssel unsichtbar ab. Er gilt ein Jahr. Wann er abläuft, steht im Builder unter Einstellungen, Server.
4. **Nachsehen:** `./heim.sh pruefen`. Überall soll ein Haken stehen.
5. **Öffnen am PC:** Der Builder ist erst nur auf der Maschine selbst offen. Am PC ein Terminal öffnen, `ssh -L 8480:127.0.0.1:8480 DEIN-NAME@192.168.2.21` eingeben, das Fenster offen lassen und im Browser `http://localhost:8480` öffnen.

Schritt 5 brauchst du nur, bis das Heimnetz offen ist.

## Am Handy öffnen

Ohne HTTPS ginge dein Passwort offen durchs WLAN. Deshalb macht der Builder es selbst, mit einem eigenen Zertifikat, das du einmal je Gerät installierst.

1. **Auf der Debian-Maschine:** `./heim.sh https`. Danach ist der Builder im Heimnetz unter `https://192.168.2.21:8443` offen, die Vorschau läuft unter 8444. Die Maschine braucht dafür im Router eine feste Adresse.
2. **Zertifikat auf den PC holen** (PowerShell): `scp DEIN-NAME@192.168.2.21:gnista-builder/heim/zertifikat/gnista-builder.crt .` Der Ort hängt davon ab, wohin du geklont hast, das Skript zeigt ihn an. Die Datei ist nicht geheim. Hol sie trotzdem nur auf diesem Weg, damit dir niemand eine andere unterschiebt.
3. **Am PC installieren:** in derselben PowerShell `certutil -user -addstore Root gnista-builder.crt`. Windows fragt nach und zeigt einen Fingerabdruck. Danach den Browser neu starten.
4. **Am Android-Handy installieren:** Schick dir die Datei vom PC aufs Handy. In den Einstellungen nach „CA-Zertifikat“ suchen, „Trotzdem installieren“ wählen und die Datei antippen. Die Namen sind je nach Hersteller etwas anders. Android meldet danach, dass das Netzwerk überwacht werden könnte. Das steht bei jedem selbst installierten Zertifikat da.
5. **Öffnen:** `https://192.168.2.21:8443`, am besten in Chrome, und dort „Zum Startbildschirm hinzufügen“.

Das Zertifikat gilt nur für diese eine Adresse. Mit ihm kann niemand andere Seiten vortäuschen. Der Schlüssel dazu liegt in `https-stamm`, nur für den Verwalter lesbar und in keinem Container. Beim Starten erneuert das Skript das Zertifikat des Servers, wenn es bald abläuft, auf den Geräten ist dann nichts zu tun. Ändert sich die Adresse der Maschine, einmal `./heim.sh https NEUE-ADRESSE` und das neue Zertifikat installieren.

Zurücknehmen: `./heim.sh https-aus`. Gib 8443 und 8444 nie im Router frei. Geräte mit einer Adresse von außerhalb weist der Builder zusätzlich ab.

## Alte Entwürfe mitnehmen

1. In der Windows-App: Einstellungen, Meine Projekte (früher Verlauf), „Alles exportieren“. In der Datei sind Entwürfe, alte Fassungen, Bilder und Einstellungen, aber keine Schlüssel. In der Windows-App wird nichts gelöscht.
2. Auf dem Server: Einstellungen, Server, „Datei wählen“. Danach stehen die Zahlen aus der Datei und vom Server nebeneinander. Zweimal einlesen verdoppelt nichts. Was du auf dem Server schon weitergebaut hast, bleibt, der Stand vom PC kommt daneben.

## Im Alltag

| Befehl | Was er tut |
| --- | --- |
| `./heim.sh pruefen` | sieht nach, ob alles läuft und alles zu ist |
| `./heim.sh https` / `https-aus` | im Heimnetz öffnen, auch fürs Handy, oder wieder nur auf der Maschine |
| `./heim.sh passwort` | neues Passwort, alle Geräte melden sich neu an |
| `./heim.sh claude` | neuer Schlüssel für Claude |
| `./heim.sh sichern` | sofort sichern, sonst jede Nacht um 3 Uhr, 14 Stände bleiben |
| `./heim.sh wiederherstellen DATEI` | Verlauf aus einer Sicherung, der jetzige Stand bleibt daneben liegen |
| `./heim.sh aktualisieren` | neue Version. Startet sie nicht, kommt die alte zurück |
| `./heim.sh stoppen` / `starten` | anhalten und wieder starten |

Die Sicherungen liegen auf derselben Maschine: `sicherungen/verlauf` und getrennt davon `sicherungen/schluessel`. Kopier den ersten Ordner ab und zu woandershin, sonst sind bei einer kaputten Platte beide weg.

## Später ein eigenes HTTPS-Tor davor

Nur nötig, wenn einmal ein Tor mit eigenen Namen davor soll. Danach `./heim.sh adresse builder.home.arpa vorschau.home.arpa` eingeben. Ohne HTTPS weigert sich der Builder, unter einem anderen Namen als localhost zu starten.

- **Zwei Namen**, zum Beispiel `builder.home.arpa` und `vorschau.home.arpa`. Die Vorschau zeigt fremden Seitencode und braucht deshalb ihren eigenen. Beide zeigen auf `127.0.0.1:8480`. Läuft das Tor in einem Container, siehe `compose.tor.yml`.
- **HTTPS mit einem Zertifikat, dem PC und Handy vertrauen.** Für `home.arpa` stellt niemand öffentlich eins aus, das Tor braucht also ein eigenes Stammzertifikat, das einmal auf jedem Gerät installiert wird.
- **Der Name bleibt erhalten** (`Host`), **WebSocket** geht durch, Uploads bis 150 MB sind erlaubt.
- **`X-Forwarded-For`**: Das Tor hängt die Adresse des Geräts hinten an oder setzt sie neu. Danach richtet sich die Wartezeit bei falschen Passwörtern.
- Kein Anschluss am Router: Der Builder ist nie aus dem Internet erreichbar.

## Wie es aufgebaut ist

| Container | Aufgabe | Netz | Speicher |
| --- | --- | --- | --- |
| `builder` | Oberfläche, Anmeldung, Ablauf, Claude Code, Verlauf, Schlüssel | nur zur Tür | 1 GB |
| `pruefer` | probiert gebaute Seiten in Electron aus, wie die Windows-App | keins, nur eine Socket-Datei | 1,5 GB |
| `tuer` | reicht Anschluss 8480 und mit HTTPS 8443 und 8444 herein und lässt nur Claude, Wikimedia und Vercel hinaus | beide Seiten | 128 MB |

Die Tür gibt es, weil Docker allein das Heimnetz nicht sperrt. Kein Container hat Verwalterrechte oder Zugriff auf Docker. Die Sandbox von Chromium bleibt an, dafür ist `seccomp.json` da: Es ist das Standardprofil von Docker, dazu dürfen `clone`, `unshare` und `chroot`. Geht die Sandbox nicht, startet der Prüfer nicht.

Immer nur ein Bau läuft, weitere warten sichtbar. Ist auf der Maschine zu wenig frei, wartet der Builder. Wird es mitten im Bau eng, bricht er ab, damit alles andere auf der Maschine weiterläuft. Die Grenzen lassen sich in `.env` ändern: `FREI_CLAUDE_MB`, `FREI_PRUEFEN_MB`, `FREI_NOT_MB`.

**Bekannte Grenze:** Eine gebaute Seite kann in der Vorschau nichts laden und nichts wegschicken. Nur WebRTC lässt sich im Browser nicht über die Inhaltsregel sperren, es wird vor dem Start der Seite entfernt.

## Tests

- `node heim/test/module.js`: die Bausteine einzeln
- `node heim/test/browser.js bau`, `sperren` und `umzug`: im echten Browser, nur Claude ist nachgestellt
- `heim/test/vergleich.js`: Prüfer im Container gegen die Prüfung der App

Vorher `npm ci` im Hauptordner und in `heim/builder`, dazu Playwright.
