# Gnista Kundenserver

Zeigt fertige Seiten aus dem Builder öffentlich an und verschickt ihre Kontaktformulare. Gehört nicht zur Windows-App. Läuft auf einem gemieteten Server und zu Hause gleich, gebraucht wird nur Docker.

Ausführliche Anleitung für zu Hause, Schritt für Schritt: https://claude.ai/artifact/SPKVvbTgjK7J85job8ANeD

## Was du brauchst
- Ein Gerät mit Linux, 64 Bit, mindestens 2 GB Arbeitsspeicher und 20 GB Platz, das immer läuft. Gemietet reicht der kleinste Server.
- Docker mit Compose.
- Eine Domain. Zu Hause muss sie bei Cloudflare liegen (kostenlos).
- Ein E-Mail-Postfach mit SMTP-Zugang, am besten unter deiner Domain, mit SPF und DKIM. Der Server verschickt nicht selbst, sondern über dieses Postfach.

## Aufspielen
```
mkdir -p ~/gnista && cd ~/gnista
curl -fsSL https://github.com/sirseagull69/ui-bauer-updates/archive/refs/heads/main.tar.gz | tar -xz --strip-components=2 --wildcards '*/server/*'
./gnista.sh einrichten
```
- **zuhause:** Der Server baut selbst eine Verbindung zu Cloudflare auf (Tunnel). Am Router bleibt alles zu, eine feste Adresse ist nicht nötig. Der Zugang liegt in `tunnel/`.
- **gemietet:** Vorher `A` (und `AAAA`) für `deinedomain.de` und `*.deinedomain.de` auf den Server zeigen lassen, Ports 80 und 443 offen. Die Zertifikate holt Caddy.

`./gnista.sh` ohne Befehl zeigt alles: `pruefen`, `sichern`, `taeglich`, `wiederherstellen`, `aktualisieren`, `starten`, `stoppen`.

## Umziehen
Alt: `./gnista.sh sichern`, dann `./gnista.sh stoppen`. Neu: Ordner holen wie oben, Sicherung hineinlegen, `./gnista.sh wiederherstellen <datei>`. Der Tunnel zieht mit, an der Domain ändert sich nichts. Nie beide gleichzeitig laufen lassen.
Wer danach ohne Cloudflare auskommen will: in `.env` `COMPOSE_PROFILES='direkt'`, `IP_KOPF='x-forwarded-for'` setzen, Cloudflare aus `DIENSTE` nehmen, DNS umstellen, `./gnista.sh starten`.

## Eine Kundenseite online bringen
1. Im Builder bauen und speichern. Ältere Seite mit Formular: erst „Mach das Kontaktformular sendefähig“ eingeben.
2. In der Verwaltung hochladen, Angaben eintragen, mit „Ansehen“ prüfen und dabei einmal selbst das Formular abschicken. Die Mail muss ankommen.
3. Freischalten. Das geht erst, wenn keine Platzhalter wie `[TELEFON]` mehr da sind, die Angaben für Impressum und Datenschutz stehen und bei einem Formular die Empfängeradresse eingetragen ist.
4. Eigene Domain des Kunden: in der Verwaltung eintragen. Zu Hause muss die Domain in deinem Cloudflare-Konto liegen, dort zwei `CNAME` (`@` und `www`) auf `<Tunnel-Kennung>.cfargotunnel.com` mit eingeschaltetem Proxy. Die Kennung steht in `tunnel/config.yml`. Gemietet: `A`/`AAAA` für die Domain und `www` auf den Server.

Sofort sperren: „Offline nehmen“. Kündigung: Die Seite ist die HTML-Datei aus dem Builder, sie gehört dem Kunden.
Vollbild-Seiten ohne Scrollen (Spiele) vorher ansehen: Dort können die Links zu Impressum und Datenschutz verdeckt sein.

## Welche Daten wo und wie lange liegen
| Daten | Ort | Dauer |
|---|---|---|
| Anfrage aus dem Formular | `daten/warteschlange` auf dem Server, dann Postfach des Kunden | auf dem Server, bis der Mailserver sie angenommen hat, meist Sekunden. Klappt der Versand nicht, bleibt sie liegen und die Verwaltung zeigt es an |
| Kopie im Postausgang | nur, falls dein Mailanbieter gesendete SMTP-Mails ablegt | in den Einstellungen des Postfachs prüfen und abschalten |
| IP-Adresse beim Absenden | nur im Arbeitsspeicher, unkenntlich gemacht | höchstens eine Stunde |
| Besuche | werden nicht protokolliert | – |
| Kundenseiten und Angaben | `daten/seiten` | bis zum Löschen, dazu die letzten fünf Fassungen |

Beteiligt: du (Betrieb), der Vermieter des Servers, der Anbieter des Postfachs, Let's Encrypt (nur Domainnamen), zu Hause Cloudflare (USA, leitet alle Aufrufe weiter und kann den Verkehr dabei sehen). Mit jedem Kunden mit Formular braucht es einen Vertrag zur Auftragsverarbeitung, mit Vermieter und Mailanbieter ebenso.
Die Texte in `recht.js` sind eine Vorlage und nicht rechtlich geprüft. Eigene Texte des Kunden kann man in der Verwaltung eintragen.

## Schutz
- **Spam:** verstecktes Feld, unterschriebene Einmal-Marke, mindestens drei Sekunden bis zum Absenden, höchstens drei Links, je Anschluss 5 Anfragen pro Stunde, je Seite 200 am Tag. Wer abgelehnt wird, bekommt das gesagt.
- Der Empfänger steht nur auf dem Server. Besucher bekommen keine automatische Mail, damit niemand das Formular zum Verschicken benutzt.
- Kundenseiten dürfen nichts von anderen Servern laden und nur mit ihrem eigenen Formular reden.
- Zehn falsche Schlüssel sperren einen Anschluss für eine Stunde.

## Sichern
`./gnista.sh sichern` schreibt Seiten, Einstellungen, Zugänge und unzugestellte Anfragen in eine Datei unter `sicherungen/`, die letzten 14 bleiben. `./gnista.sh taeglich` macht das jede Nacht. Einen anderen Ort (USB-Platte) gibt man mit `GNISTA_SICHERUNG=/pfad ./gnista.sh taeglich` an. Die Datei enthält Passwörter, also geschützt aufheben.

## Wie die Seite das Formular benutzt
Der Builder baut `<form data-kontakt>` und ruft `await window.gnistaSenden(form)` auf. Der Server setzt das Skript dafür selbst ein und liefert `{ ok: true }` oder `{ ok: false, text }`. Ohne Server fehlt die Funktion, dann sagt die Seite, dass nichts verschickt wird.

## Tests
`npm ci && node test.js`. Startet alles lokal mit einem Test-Mailserver, nichts verlässt den Rechner.
