# Gnista Kundenserver

Zeigt fertige Seiten aus dem Builder öffentlich an und verschickt ihre Kontaktformulare. Gehört nicht zur Windows-App. Läuft auf einem gemieteten Server und zu Hause gleich, gebraucht wird nur Docker.

## Was du brauchst
- Einen Linux-Server mit Docker (1 GB Arbeitsspeicher reicht) oder einen Rechner zu Hause, der immer läuft.
- Eine Domain, bei der du DNS-Einträge setzen kannst.
- Ein E-Mail-Postfach mit SMTP-Zugang, am besten unter deiner Domain. Der Server verschickt nicht selbst, sondern über dieses Postfach. Bei der Domain müssen SPF und DKIM des Anbieters eingetragen sein, sonst landen Anfragen im Spam.

## Aufspielen
1. Ordner `server` auf den Server kopieren.
2. `cp .env.beispiel .env`, ausfüllen, `chmod 600 .env`. Schlüssel erzeugen: `openssl rand -hex 24`.
3. Je nach Ort:
   - **Gemietet, oder zu Hause mit Portfreigabe für 80 und 443:** DNS-Einträge `A` (und `AAAA`, falls IPv6) für `deinedomain.de` und `*.deinedomain.de` auf den Server. Dann `docker compose --profile direkt up -d --build`. Die Zertifikate holt Caddy selbst. Wechselt die Adresse zu Hause, braucht es DynDNS.
   - **Zu Hause ohne Portfreigabe:** Domain zu Cloudflare umziehen, dort einen Tunnel anlegen, `deinedomain.de` und `*.deinedomain.de` auf `http://app:8080` zeigen lassen, Token in die `.env`, `IP_KOPF=cf-connecting-ip` aktivieren. Dann `docker compose --profile tunnel up -d --build`. Eigene Kundendomains müssen dafür ebenfalls bei Cloudflare liegen, und Cloudflare sieht den Verkehr mit (gehört in `DIENSTE`). Vorher prüfen, ob der Internetvertrag das erlaubt.
4. `docker compose logs app` muss „Mailversand ist bereit“ zeigen.
5. `https://verwaltung.deinedomain.de` öffnen und mit dem Schlüssel anmelden.

Neue Fassung des Servers: Ordner ersetzen (die `.env` behalten), denselben `docker compose`-Befehl noch mal ausführen.

## Eine Kundenseite online bringen
1. Im Builder bauen und speichern. Ältere Seite mit Formular: erst „Mach das Kontaktformular sendefähig“ eingeben.
2. In der Verwaltung hochladen, Angaben eintragen, mit „Ansehen“ prüfen und dabei einmal selbst das Formular abschicken. Die Mail muss ankommen.
3. Freischalten. Das geht erst, wenn keine Platzhalter wie `[TELEFON]` mehr da sind, die Angaben für Impressum und Datenschutz stehen und bei einem Formular die Empfängeradresse eingetragen ist.
4. Eigene Domain des Kunden: dort `A`/`AAAA` für die Domain und `www` auf den Server, danach in der Verwaltung eintragen.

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

Beteiligt: du (Betrieb), der Vermieter des Servers, der Anbieter des Postfachs, Let's Encrypt (nur Domainnamen), beim Tunnel Cloudflare. Mit jedem Kunden mit Formular braucht es einen Vertrag zur Auftragsverarbeitung, mit Vermieter und Mailanbieter ebenso.
Die Texte in `recht.js` sind eine Vorlage und nicht rechtlich geprüft. Eigene Texte des Kunden kann man in der Verwaltung eintragen.

## Schutz
- **Spam:** verstecktes Feld, unterschriebene Einmal-Marke, mindestens drei Sekunden bis zum Absenden, höchstens drei Links, je Anschluss 5 Anfragen pro Stunde, je Seite 200 am Tag. Wer abgelehnt wird, bekommt das gesagt.
- Der Empfänger steht nur auf dem Server. Besucher bekommen keine automatische Mail, damit niemand das Formular zum Verschicken benutzt.
- Kundenseiten dürfen nichts von anderen Servern laden und nur mit ihrem eigenen Formular reden.
- Zehn falsche Schlüssel sperren einen Anschluss für eine Stunde.

## Sichern
`docker compose exec -T app tar -C /daten -cf - . > sicherung.tar` (täglich, an einen anderen Ort). Enthält unzugestellte Anfragen, also geschützt aufheben.

## Wie die Seite das Formular benutzt
Der Builder baut `<form data-kontakt>` und ruft `await window.gnistaSenden(form)` auf. Der Server setzt das Skript dafür selbst ein und liefert `{ ok: true }` oder `{ ok: false, text }`. Ohne Server fehlt die Funktion, dann sagt die Seite, dass nichts verschickt wird.

## Tests
`npm ci && node test.js`. Startet alles lokal mit einem Test-Mailserver, nichts verlässt den Rechner.
