#!/usr/bin/env bash
# Startet Ole und Valv auf dem Server. Kann man gefahrlos mehrmals starten.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/gemeinsam.sh"
cd "$TECHNIK"
sag 'Ole und Valv werden geprüft ...'
pruefe_docker

# Einstellungen: nur was fehlt wird eingetragen, Vorhandenes bleibt
[ -n "$(wert ENDUNG)" ] || setze ENDUNG home.arpa
[ -n "$(wert PORT_AUSSEN)" ] || setze PORT_AUSSEN 80
if [ -z "$(wert SERVER_ADRESSE)" ]; then ip="$(ip -4 route get 192.0.2.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1 || true)"; [ -n "$ip" ] || ip="$(hostname -I 2>/dev/null | cut -d' ' -f1 || true)"; [ -z "$ip" ] || setze SERVER_ADRESSE "$ip"; fi
[ -n "$(wert SCHEMA)" ] || setze SCHEMA https
chmod 600 "$EINST"
ENDUNG="$(wert ENDUNG)"; PORT="$(wert PORT_AUSSEN)"; SCHEMA="$(wert SCHEMA)"; SCHEMA="${SCHEMA:-http}"
[[ "$PORT" =~ ^[0-9]+$ ]] || ende "In technik/.env steht bei PORT_AUSSEN keine Zahl: $PORT"
[ "$ENDUNG" != localhost ] || ende 'In technik/.env steht ENDUNG=localhost. Das ist die Einstellung vom PC, auf dem Server gehört dort home.arpa hin.'

# Verschlüsselt geht es nach außen, und nur an der einen Adresse im Heimnetz, nie an allen
IP="$(wert SERVER_ADRESSE)"; OFFEN="$(wert TOR_ADRESSE)"
if [ "$SCHEMA" = https ]; then [ "$PORT" != 443 ] || ende 'PORT_AUSSEN in technik/.env muss 80 sein. Die verschlüsselte Tür 443 kommt von selbst dazu.'; fi
case "$OFFEN" in ''|127.0.0.1) ;; 0.0.0.0|'::'|'[::]') ende 'In technik/.env steht bei TOR_ADRESSE „alle“. Das öffnet das Tor in jedem Netz dieser Maschine. Nimm die Adresse im Heimnetz.';; *) [ "$SCHEMA" = https ] || ende 'Das Tor ist fürs Heimnetz geöffnet, aber die Verschlüsselung ist aus. Stell in technik/.env SCHEMA=https ein oder lösch die Zeile TOR_ADRESSE.';; esac

# Sicherungen: der Ordner ist nur für den Verwalter lesbar, darin liegen auch Schlüssel
S="$(wert SICHERUNGEN)"; S="${S:-../Sicherungen}"; mkdir -p "$S"; chmod 700 "$S"

# Platz für mehr als 28 Projekte. Docker vergibt sonst nur rund 30 eigene Netze
D=/etc/docker/daemon.json; NETZE='[{"base": "10.200.0.0/16", "size": 24}]'
if ! grep -qs '"default-address-pools"' "$D"; then
  if [ "$(id -u)" != 0 ]; then sag "Hinweis: Mehr als etwa 28 Projekte gehen erst, wenn du dieses Skript einmal mit sudo startest."
  elif grep -q '^10\.200\.' <<< "$(ip route 2>/dev/null)"; then sag 'Hinweis: Der Bereich 10.200 ist in deinem Netz schon vergeben. Es bleibt bei höchstens etwa 28 Projekten.'
  elif frage 'Docker muss einmal kurz neu starten, damit mehr als 28 Projekte Platz haben. Alles, was in Docker läuft, ist dabei etwa eine Minute weg. Jetzt machen?'; then
    neu="$(mktemp)"
    if [ -s "$D" ]; then
      command -v python3 >/dev/null || ende "In $D stehen schon Einstellungen, und zum Ergänzen fehlt python3. Es wurde nichts geändert. Schick Claude dieses Fenster."
      python3 -I - "$D" "$NETZE" 2>/dev/null > "$neu" <<'P' || ende "$D ließ sich nicht lesen. Es wurde nichts geändert."
import json,sys
d=json.load(open(sys.argv[1])); d['default-address-pools']=json.loads(sys.argv[2]); print(json.dumps(d,indent=2))
P
    else printf '{\n  "default-address-pools": %s\n}\n' "$NETZE" > "$neu"; fi
    if command -v dockerd >/dev/null; then dockerd --validate --config-file "$neu" >/dev/null 2>&1 || ende 'Docker würde die neue Einstellung nicht annehmen. Es wurde nichts geändert.'; fi
    mkdir -p /etc/docker; vorher=''; [ ! -e "$D" ] || { vorher="$D.vor-smedja-$(date +%Y%m%d-%H%M%S)"; cp -p "$D" "$vorher"; }
    install -m 644 "$neu" "$D"; rm -f "$neu"; sag 'Docker startet neu ...'
    if ! systemctl restart docker; then
      if [ -n "$vorher" ]; then cp -p "$vorher" "$D"; else rm -f "$D"; fi
      systemctl reset-failed docker 2>/dev/null || true; systemctl restart docker || true; ende 'Docker kam mit der neuen Einstellung nicht hoch. Die alte ist wieder da.'; fi
    for _ in $(seq 60); do docker info >/dev/null 2>&1 && break; sleep 1; done
  fi
fi

# Nach einem Neustart der Maschine soll alles von selbst wiederkommen
if command -v systemctl >/dev/null && [ "$(systemctl is-enabled docker 2>/dev/null || true)" != enabled ]; then
  if [ "$(id -u)" = 0 ]; then systemctl enable docker >/dev/null 2>&1 || sag 'Hinweis: Docker startet nach einem Neustart der Maschine nicht von selbst.'; else sag 'Hinweis: Docker startet nach einem Neustart der Maschine nicht von selbst. Starte dieses Skript einmal mit sudo, dann schon.'; fi
fi

# Ist eine Tür schon von einem anderen Programm belegt? Dann keine andere nehmen, sonst ändern sich alle Adressen
frei(){ local p="$1" wer="${2:-gnista-tor}" anderer
  anderer="$(docker ps --filter "publish=$p" --format '{{.Names}}' | grep -v "^$wer\$" | head -n 1 || true)"
  if [ -z "$anderer" ] && [ -z "$(docker ps -q --filter "name=^$wer\$" --filter "publish=$p")" ]; then
    if command -v ss >/dev/null && [ -n "$(ss -Hltn "sport = :$p" 2>/dev/null)" ]; then anderer="$(ss -Hltnp "sport = :$p" 2>/dev/null | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | head -n 1)"; anderer="${anderer:-einem Programm, dessen Namen ich hier nicht sehe}"; fi
    # Ohne das Programm ss reicht der Versuch, ob dort jemand antwortet
    if [ -z "$anderer" ] && (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then anderer='einem Programm, dessen Namen ich hier nicht sehe'; fi
  fi
  [ -z "$anderer" ] || ende "Port $p ist schon belegt, und zwar von: $anderer. Ole nimmt absichtlich keinen anderen, weil sich sonst alle Adressen ändern. Beende das Programm oder gib ihm einen anderen Port, und starte dann nochmal."; }
frei "$PORT"; [ "$SCHEMA" != https ] || frei 443
HANDY="$(wert HANDY_PORT)"; frei "${HANDY:-8899}" gnista-handy
compose(){ docker compose -f compose.yml -f compose.server.yml "$@"; }

# Das Netz für andere Programme hinter dem Tor. Ohne eigenen Weg nach draußen, es verbindet nur das Tor mit ihnen
docker network inspect gnista-fremd >/dev/null 2>&1 || docker network create --internal --label gnista=1 gnista-fremd >/dev/null || ende 'Das Netz gnista-fremd ließ sich nicht anlegen. Schick Claude, was oben steht.'

sag 'Ole und Valv werden gestartet.'
da="$(docker image ls -q smedja-valv/leitung)"
[ -n "$da" ] || echo '  Beim ersten Mal werden etwa 2 GB geladen. Das dauert je nach Internet 5 bis 20 Minuten.'
if ! compose build; then
  [ -n "$da" ] || ende 'Das Vorbereiten ging nicht. Schick Claude, was oben steht.'
  sag 'Neu vorbereiten ging nicht, vielleicht fehlt das Internet. Es geht mit dem letzten Stand weiter.'
fi
compose up -d --no-build || ende 'Das Starten ging nicht. Schick Claude, was oben steht.'
for i in $(seq 121); do [ "$(docker inspect gnista-leitung -f '{{.State.Health.Status}}' 2>/dev/null)" != healthy ] || break; [ "$i" -lt 121 ] || ende 'Ole antwortet nicht. Schick Claude die Ausgabe von: docker logs --tail 40 gnista-leitung'; sleep 1; done
# Die Tür geht kurz nach der Leitung auf. Geprüft wird von innen: Ohne Anmeldung muss sie zu sein, und das Zertifikat muss stimmen
pruefe(){ docker exec gnista-leitung node -e '
  const [host, schema, port] = process.argv.slice(1), h = require(schema === "https" ? "node:https" : "node:http"), fs = require("fs");
  h.get({host:"gnista-tor", port:schema === "https" ? 443 : port, path:"/api/stand", servername:host, headers:{Host:host + (schema === "http" && port !== "80" ? ":" + port : "")}, ...(schema === "https" ? {ca:fs.readFileSync("/zert/offen/heim.crt")} : {}), timeout:5000}, r => process.exit(r.statusCode === 401 ? 0 : 1)).on("error", e => { console.error(e.message); process.exit(1); })' "ole.$ENDUNG" "$SCHEMA" "$PORT"; }
for i in $(seq 61); do grund="$(pruefe 2>&1)" && break; [ "$i" -lt 61 ] || ende "Das Tor antwortet nicht richtig ($grund). Schick Claude die Ausgabe von: docker logs --tail 40 gnista-tor"; sleep 1; done

# Erst jetzt, wo Anmeldung und Verschlüsselung geprüft sind, darf das Heimnetz herein
if [ "$SCHEMA" = https ] && [ -n "$IP" ] && [ -z "$OFFEN" ]; then
  if frage "Anmeldung und Verschlüsselung laufen. Das Tor jetzt für dein Heimnetz unter $IP öffnen?"; then setze TOR_ADRESSE "$IP"; OFFEN="$IP"; compose up -d --no-build tor || ende 'Das Öffnen ging nicht. Schick Claude, was oben steht.'
    for i in $(seq 61); do pruefe >/dev/null 2>&1 && break; [ "$i" -lt 61 ] || ende 'Das Tor kam nach dem Öffnen nicht zurück. Schick Claude die Ausgabe von: docker logs --tail 40 gnista-tor'; sleep 1; done
  else sag 'Das Tor bleibt zu. Starte dieses Skript nochmal, wenn du es öffnen willst.'; fi
fi

H=''; [ "$SCHEMA" = https ] || [ "$PORT" = 80 ] || H=":$PORT"
if [ "$SCHEMA" = https ]; then
  sag 'Neues Gerät? Öffne dort zuerst diese Seite und folge ihr, einmal je Gerät:'
  echo "  http://${OFFEN:-127.0.0.1}/geraet"
  sag 'Der Fingerabdruck dort muss dieser hier sein:'; echo "  $(docker exec gnista-leitung cat /zert/offen/abdruck.txt)"
fi
sag 'Diese Links schließen einmal auf und gelten 5 Minuten. Du brauchst nur einen, beim ersten Mal und wenn du das Passwort vergessen hast:'
for p in ole valv; do echo "  $SCHEMA://$p.$ENDUNG$H/eintritt?karte=$(docker exec gnista-leitung node karte.js | tr -d '\r\n')"; done
echo '  Gib sie niemandem, auch nicht Claude. Wer einen davon öffnet, ist drin.'
if grep -q '127\.0\.0\.1:' <<< "$(docker port gnista-tor 2>/dev/null)"; then echo; echo '  Das Tor ist noch zu: Die Links gehen bisher nur auf dieser Maschine selbst.'; fi
echo; echo '  Alles läuft weiter, auch wenn du dieses Fenster schließt.'; echo
