#!/usr/bin/env bash
# Bedient den Gnista Kundenserver. Ohne Befehl zeigt es, was es kann.
set -euo pipefail
umask 077
cd "$(dirname "$(readlink -f "$0")")"
HIER=$PWD; ABLAGE=${GNISTA_SICHERUNG:-$HIER/sicherungen}; QUELLE=https://github.com/sirseagull69/ui-bauer-updates/archive/refs/heads/main.tar.gz
WEG=(); trap 'for x in "${WEG[@]}"; do rm -rf -- "$x"; done' EXIT
sag() { printf '%s\n' "$*"; }
halt() { printf 'Halt: %s\n' "$*" >&2; exit 1; }
wert() { sed -n "s/^$1='\(.*\)'\$/\1/p" .env | head -1; }
frag() { local a; while :; do read -r -p "$1${2:+ [$2]}: " a || halt 'Abgebrochen.'; a=${a:-${2:-}}; case $a in *\'*) sag 'Bitte ohne das Zeichen '"'"'.';; '') sag 'Bitte ausfüllen.';; *) ANTWORT=$a; return;; esac; done; }
bereit() {
  command -v docker >/dev/null || halt 'Docker fehlt. Installieren: curl -fsSL https://get.docker.com | sudo sh'
  docker info >/dev/null 2>&1 || halt 'Docker antwortet nicht. Einmal „sudo usermod -aG docker $USER“ eingeben, abmelden, wieder anmelden.'
  docker compose version >/dev/null 2>&1 || halt 'Docker Compose fehlt (Paket docker-compose-plugin).'
}
eingerichtet() { [ -f .env ] || halt 'Noch nicht eingerichtet. Erst: ./gnista.sh einrichten'; }
wolke() { docker run --rm -i --user "$(id -u):$(id -g)" -e HOME=/tunnel -v "$HIER/tunnel:/tunnel" cloudflare/cloudflared:latest tunnel "$@"; }

tunnel_anlegen() {
  local d=$1 id; mkdir -p tunnel
  if [ ! -f tunnel/tunnel.json ]; then
    sag ''; sag 'Gleich erscheint ein langer Link. Öffne ihn im Browser, melde dich bei Cloudflare an und wähle deine Domain aus.'
    [ -f tunnel/.cloudflared/cert.pem ] || wolke login
    [ -f tunnel/.cloudflared/cert.pem ] || halt 'Die Anmeldung bei Cloudflare hat nicht geklappt. Starte den Befehl einfach noch mal.'
    wolke create --credentials-file /tunnel/tunnel.json "gnista-$(date +%Y%m%d-%H%M%S)"
  fi
  id=$(sed -n 's/.*"TunnelID":"\([0-9a-f-]*\)".*/\1/p' tunnel/tunnel.json); [ -n "$id" ] || halt 'Die Datei tunnel/tunnel.json ist unvollständig.'
  printf 'tunnel: %s\ncredentials-file: /tunnel/tunnel.json\ningress:\n  - service: http://app:8080\n' "$id" > tunnel/config.yml
  if [ -f tunnel/.cloudflared/cert.pem ]; then
    # Vorhandene Einträge nicht überschreiben: Daran könnte schon etwas anderes hängen
    for h in "$d" "*.$d"; do wolke route dns "$id" "$h" || halt "Für $h gibt es bei Cloudflare schon einen Eintrag. Lösch ihn dort unter DNS, wenn du ihn nicht mehr brauchst, und starte den Befehl noch mal."; done
    # Der Ausweis für das Cloudflare-Konto wird nicht mehr gebraucht
    rm -rf tunnel/.cloudflared
  fi
}
starten() { docker compose up -d --build --remove-orphans; }
pruefen() {
  eingerichtet; local d; d=$(wert BASIS)
  docker compose ps --format '{{.Service}}: {{.Status}}'
  docker compose exec -T app node start.js --mailtest || true
  if curl -fsS -m 15 -o /dev/null "https://verwaltung.$d/" 2>/dev/null; then sag "Von außen erreichbar: https://verwaltung.$d"; else sag "Von außen noch nicht erreichbar: https://verwaltung.$d (nach dem Einrichten kann das ein paar Minuten dauern)"; fi
}
einrichten() {
  bereit; [ ! -f .env ] || halt 'Schon eingerichtet. Zum Ändern die Datei .env bearbeiten, dann: ./gnista.sh starten'
  sag 'Ich frage ein paar Dinge. Steht etwas in Klammern, reicht die Eingabetaste.'; sag ''
  local d ort w name adr mail host port user pass abs anb key
  frag 'Deine Domain, zum Beispiel meinefirma.de'; d=$(printf %s "$ANTWORT" | tr 'A-Z' 'a-z' | sed 's#^https\?://##;s#^www\.##;s#/.*##'); [[ $d =~ ^([a-z0-9-]+\.)+[a-z]{2,}$ ]] || halt "„$d“ ist keine Domain."
  frag 'Steht der Server zu Hause oder ist er gemietet? (zuhause/gemietet)' zuhause; ort=$ANTWORT; case $ort in zuhause) w=tunnel;; gemietet) w=direkt;; *) halt 'Bitte zuhause oder gemietet eingeben.';; esac
  frag 'Dein Vor- und Nachname'; name=$ANTWORT; frag 'Deine Anschrift (Straße Nummer, PLZ Ort)'; adr=$ANTWORT
  frag 'E-Mail, unter der dich Leute erreichen' "kontakt@$d"; mail=$ANTWORT
  sag ''; sag 'Jetzt das Postfach, das die Anfragen verschickt. Die Angaben stehen beim Anbieter unter „SMTP“ oder „Postausgang“.'
  frag 'Postausgangsserver, zum Beispiel smtp.anbieter.de'; host=$ANTWORT; frag 'Port (465 oder 587)' 465; port=$ANTWORT; [[ $port =~ ^[0-9]+$ ]] || halt 'Der Port ist eine Zahl.'
  frag 'Benutzername' "formular@$d"; user=$ANTWORT
  while :; do read -r -s -p 'Passwort (bleibt beim Tippen unsichtbar): ' pass || halt 'Abgebrochen.'; sag ''; case $pass in '') ;; *\'*) sag "Ein Passwort mit dem Zeichen ' geht hier nicht. Ändere es beim Anbieter.";; *) break;; esac; done
  frag 'Absender der Mails' "$user"; abs=$ANTWORT; frag 'Name des Postfach-Anbieters'; anb=$ANTWORT
  [ $w = direkt ] || tunnel_anlegen "$d"
  key=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')
  { printf "BASIS='%s'\nVERWALTUNG_SCHLUESSEL='%s'\nSMTP_HOST='%s'\nSMTP_PORT='%s'\nSMTP_USER='%s'\nSMTP_PASS='%s'\nABSENDER='%s'\nHOSTING='%s'\nBETREIBER_MAIL='%s'\n" "$d" "$key" "$host" "$port" "$user" "$pass" "$abs" "$name, $adr" "$mail"
    if [ $w = tunnel ]; then printf "DIENSTE='%s (Postfach), Cloudflare, Inc., USA (leitet die Aufrufe weiter)'\nIP_KOPF='cf-connecting-ip'\n" "$anb"; else printf "DIENSTE='%s (Postfach)'\nIP_KOPF='x-forwarded-for'\n" "$anb"; fi
    printf "COMPOSE_PROFILES='%s'\nBENUTZER='%s'\n" "$w" "$(id -u)"; } > .env.neu; mv .env.neu .env
  starten; sleep 5; sag ''; pruefen; sag ''
  sag "Fertig. Verwaltung: https://verwaltung.$d"; sag "Dein Schlüssel dafür (gut aufheben, nicht weitergeben): $key"
}
sichern() {
  bereit; eingerichtet; mkdir -p "$ABLAGE"; local t ziel; t=$(mktemp -d "$HIER/.sicherung.XXXXXX"); WEG+=("$t")
  ziel="$ABLAGE/gnista-$(date +%Y%m%d-%H%M%S).tar.gz"
  docker compose run --rm --no-deps -T app tar -C /daten -cf - . > "$t/daten.tar"; tar -tf "$t/daten.tar" | grep -q geheim || halt 'Die Daten ließen sich nicht lesen, nichts gesichert.'
  cp .env "$t/env"; [ ! -d tunnel ] || cp -r tunnel "$t/tunnel"
  tar -C "$t" -czf "$ziel.neu" . ; mv "$ziel.neu" "$ziel"
  # Die letzten 14 bleiben
  ls -1 "$ABLAGE"/gnista-*.tar.gz | sort -r | tail -n +15 | while read -r f; do rm -f -- "$f"; done
  sag "Gesichert: $ziel"
}
wiederherstellen() {
  bereit; [ -f "${1:-}" ] || halt 'Welche Sicherung? Beispiel: ./gnista.sh wiederherstellen gnista-20270101-030000.tar.gz'
  if [ -f .env ]; then frag 'Hier läuft schon ein Server. Alles durch die Sicherung ersetzen? (ja/nein)' nein; [ "$ANTWORT" = ja ] || halt 'Nichts geändert.'; sichern; fi
  local t; t=$(mktemp -d "$HIER/.sicherung.XXXXXX"); WEG+=("$t")
  tar -C "$t" -xzf "$1"; [ -f "$t/env" ] && [ -f "$t/daten.tar" ] || halt 'Das ist keine Sicherung von hier.'
  [ ! -f .env ] || docker compose down
  sed "s/^BENUTZER=.*/BENUTZER='$(id -u)'/" "$t/env" > .env; if [ -d "$t/tunnel" ]; then rm -rf tunnel; cp -r "$t/tunnel" tunnel; fi
  docker compose build -q app
  docker compose run --rm --no-deps -T app sh -c 'find /daten -mindepth 1 -delete; tar -C /daten -xf -' < "$t/daten.tar"
  starten; sleep 5; pruefen; sag 'Wiederhergestellt.'
}
case ${1:-} in
  einrichten) einrichten ;;
  starten) bereit; eingerichtet; starten ;;
  stoppen) bereit; eingerichtet; docker compose down; sag 'Gestoppt. Alle Kundenseiten sind jetzt nicht erreichbar. Weiter mit: ./gnista.sh starten' ;;
  pruefen) bereit; pruefen ;;
  sichern) sichern ;;
  taeglich) eingerichtet; command -v crontab >/dev/null || halt 'Das Programm cron fehlt: sudo apt install cron'
    { crontab -l 2>/dev/null | grep -v '# gnista-sicherung$' || true; printf "15 3 * * * GNISTA_SICHERUNG='%s' '%s/gnista.sh' sichern >'%s/.sicherung.log' 2>&1 # gnista-sicherung\n" "$ABLAGE" "$HIER" "$HIER"; } | crontab -; sag "Ab jetzt wird jede Nacht um 3:15 Uhr gesichert, nach: $ABLAGE" ;;
  wiederherstellen) wiederherstellen "${2:-}" ;;
  aktualisieren) sichern; t2=$(mktemp -d); curl -fsSL "$QUELLE" | tar -C "$t2" --strip-components=2 --wildcards -xz '*/server/*'; [ -f "$t2/server.js" ] || halt 'Herunterladen hat nicht geklappt.'; cp -r "$t2/." "$HIER/"; rm -rf "$t2"; docker compose pull -q --ignore-buildable; exec "$HIER/gnista.sh" starten ;;
  *) sag 'So geht es: ./gnista.sh BEFEHL'; sag ''; sag '  einrichten         fragt alles ab und startet den Server'; sag '  pruefen            zeigt, ob alles läuft'; sag '  sichern            schreibt jetzt eine Sicherung'; sag '  taeglich           sichert ab jetzt jede Nacht'; sag '  wiederherstellen   holt eine Sicherung zurück, auch auf einem neuen Gerät'; sag '  aktualisieren      holt die neueste Fassung'; sag '  starten, stoppen   schaltet den Server an und aus' ;;
esac
