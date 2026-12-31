#!/usr/bin/env bash
# Gnista Builder auf dem Heimserver einrichten und pflegen. Ohne Befehl erscheint die Übersicht.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
sag() { printf '%s\n' "$*"; }; aus() { printf 'Halt: %s\n' "$*" >&2; exit 1; }
gut() { printf '  ✓ %s\n' "$*"; }; FEHL=0; schlecht() { printf '  ✗ %s\n' "$*"; FEHL=1; }; offen() { printf '  – %s\n' "$*"; }
wurzel() { [ "$(id -u)" = 0 ] || { command -v sudo >/dev/null && exec sudo "$PWD/heim.sh" "$@"; aus "Das braucht Verwalterrechte. Melde dich mit „su -“ an und versuch es noch mal."; }; }
wert() { [ -f .env ] && sed -n "s/^$1=//p" .env | tail -1 || true; }
setzen() { touch .env; chmod 600 .env; local t; t=$(grep -v "^$1=" .env || true); printf '%s\n%s=%s\n' "$t" "$1" "$2" | sed '/^$/d' > .env.neu; chmod 600 .env.neu; mv .env.neu .env; }
dc() { local f=(-f compose.yml); [ -z "$(wert TOR_NETZ)" ] || f+=(-f compose.tor.yml); [ "$(wert HTTPS)" != ja ] || f+=(-f compose.https.yml); docker compose "${f[@]}" "$@"; }
endet() { local t; t=$(openssl x509 -in "$1" -noout -enddate 2>/dev/null) && echo $(( ($(date -d "${t#*=}" +%s) - $(date +%s)) / 86400 )); }
ordner() { mkdir -p daten geheim sicherungen/verlauf sicherungen/schluessel; chmod 700 daten geheim sicherungen sicherungen/verlauf sicherungen/schluessel; chown -R 1000:1000 daten geheim sicherungen; }
gesund() { local i; for i in $(seq 1 45); do [ "$(docker inspect -f '{{.State.Health.Status}}' gnista-builder-builder-1 2>/dev/null)" = healthy ] && [ "$(docker inspect -f '{{.State.Health.Status}}' gnista-builder-pruefer-1 2>/dev/null)" = healthy ] && return 0; sleep 2; done; return 1; }

passwort() {
  wurzel passwort; [ -t 0 ] || aus "Bitte direkt im Terminal eingeben."; ordner; local a b
  read -rsp "Neues Passwort für den Builder (man sieht beim Tippen nichts): " a; echo; read -rsp "Noch einmal: " b; echo; [ "$a" = "$b" ] || aus "Die beiden Eingaben sind verschieden."; [ "${#a}" -ge 10 ] || aus "Bitte mindestens 10 Zeichen."
  printf '%s' "$a" | docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges -v "$PWD/geheim:/geheim" gnista-builder:heim node heim/builder/passwort.js; unset a b
  if docker inspect gnista-builder-builder-1 >/dev/null 2>&1; then dc restart builder >/dev/null 2>&1; fi
}
claude_zugang() {
  wurzel claude; [ -t 0 ] || aus "Bitte direkt im Terminal eingeben."; ordner; local t
  sag "Gleich startet Claude Code und zeigt eine Adresse. Öffne sie am PC, melde dich an und gib hier den Code ein."; sag "Danach steht ein langer Schlüssel da (er beginnt mit sk-ant-oat01-). Kopier ihn, er wird gleich abgefragt."; sag "Zeig ihn niemandem und füg ihn in keinen Chat ein."; read -rp "Weiter mit Eingabetaste, oder „ü“, wenn du den Schlüssel schon hast: " t
  [ "$t" = "ü" ] || docker run --rm -it --read-only --tmpfs /tmp:mode=1777 --cap-drop ALL --security-opt no-new-privileges -e HOME=/tmp gnista-builder:heim claude setup-token || aus "Claude Code hat keinen Schlüssel erstellt."
  read -rsp "Schlüssel einfügen (man sieht nichts), dann Eingabetaste: " t; echo; t=${t//[[:space:]]/}
  [[ "$t" =~ ^sk-ant-oat01-[A-Za-z0-9_-]{20,300}$ ]] || { unset t; aus "Das ist kein Schlüssel aus „claude setup-token“. Ein API-Schlüssel (sk-ant-api…) gehört hier nicht hin, er würde extra kosten."; }
  (umask 077; printf '{"token":"%s","seit":%s000}\n' "$t" "$(date +%s)" > geheim/claude.json.neu); unset t; chown 1000:1000 geheim/claude.json.neu; mv geheim/claude.json.neu geheim/claude.json; clear 2>/dev/null || true
  sag "Gespeichert, nur für den Builder lesbar. Er gilt ein Jahr."; sag "Ausprobieren: im Builder unter Einstellungen, Server, „Ausprobieren“."
}
einrichten() {
  wurzel einrichten; command -v docker >/dev/null || aus "Docker fehlt auf dieser Maschine."; docker compose version >/dev/null 2>&1 || aus "Das Docker-Zubehör „compose“ fehlt. Unter Debian: apt install docker-compose-plugin (oder docker-compose)."
  [ "$(cat /proc/sys/user/max_user_namespaces 2>/dev/null || echo 0)" -gt 0 ] && [ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null || echo 1)" = 1 ] || aus "Diese Maschine erlaubt die Sandbox von Chromium nicht. Ich schalte sie nicht einfach ab. Sag im Chat Bescheid."
  local frei; frei=$(df -Pm . | awk 'NR==2{print $4}'); [ "$frei" -gt 6000 ] || aus "Zu wenig Platz: Es sollten mindestens 6 GB frei sein, frei sind $((frei / 1024)) GB."
  ordner; [ -f .env ] || { cp .env.beispiel .env; chmod 600 .env; }
  sag "Die Container werden gebaut. Das dauert beim ersten Mal einige Minuten."; dc build
  [ -f geheim/passwort.json ] || passwort; starten
  sag; sag "Der Builder läuft, bisher nur auf dieser Maschine. So öffnest du ihn am PC:"; sag "  1. Am PC ein Terminal öffnen und eingeben: ssh -L 8480:127.0.0.1:8480 DEIN-NAME@192.168.2.21"; sag "  2. Das Fenster offen lassen und im Browser http://localhost:8480 öffnen."; sag "Fürs ganze Heimnetz, auch das Handy: ./heim.sh https"; [ -f geheim/claude.json ] || sag "Als Nächstes Claude verbinden: ./heim.sh claude"
}
starten() { wurzel starten; ordner; if [ "$(wert HTTPS)" = ja ] && [ "$(endet https/zertifikat.pem || echo 0)" -lt 60 ]; then ausstellen "$(cat https-stamm/adresse)"; fi; dc up -d --no-build --remove-orphans; gesund || { dc ps; aus "Etwas ist nicht hochgekommen. Mehr dazu: ./heim.sh protokoll"; }; sag "Läuft."; }
pruefen() {
  wurzel pruefen; sag "Prüfung:"; gesund && gut "Builder und Prüfer laufen" || schlecht "Builder oder Prüfer laufen nicht"
  local B="docker exec -i gnista-builder-builder-1 node" x; x=$($B -e "require('http').get({socketPath:'/verbindung/pruefer.sock',path:'/gesund'},r=>r.pipe(process.stdout)).on('error',()=>{})" 2>/dev/null || true); [[ "$x" == *'"sandbox":true'* ]] && gut "Die Sandbox von Chromium ist an" || schlecht "Die Sandbox von Chromium ist nicht an. Bitte nicht benutzen und im Chat Bescheid sagen"
  [ "$(docker inspect -f '{{.HostConfig.NetworkMode}}' gnista-builder-pruefer-1 2>/dev/null)" = none ] && gut "Der Prüfer hat kein Netz" || schlecht "Der Prüfer hat ein Netz"
  x=$(docker port gnista-builder-tuer-1 2>/dev/null || true); x=$(sort -u <<<"$x")
  if [ "$(wert HTTPS)" = ja ]; then
    [ "$x" = $'8443/tcp -> 0.0.0.0:8443\n8444/tcp -> 0.0.0.0:8444\n8480/tcp -> 127.0.0.1:8480' ] && gut "Im Heimnetz sind nur 8443 und 8444 offen" || schlecht "Die Anschlüsse stimmen nicht: $x"
    local a t; a=$(wert ADRESSE); https_geht && gut "HTTPS geht: $a" || schlecht "HTTPS geht nicht: $a"
    t=$(endet https/zertifikat.pem || echo 0); [ "$t" -gt 30 ] && gut "Das Zertifikat gilt noch $t Tage" || schlecht "Das Zertifikat läuft bald ab. Erneuern: ./heim.sh starten"
  else [ "$x" = "8480/tcp -> 127.0.0.1:8480" ] && gut "Erreichbar nur von dieser Maschine aus" || schlecht "Der Anschluss 8480 ist offen: $x"; fi
  local ip; ip=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' || true)
  x=$($B - "${ip:-192.168.2.21}" 2>/dev/null <<'JS' || true
const net = require('net'), auf = (h, p) => new Promise(r => { const s = net.connect({ host: h, port: p, timeout: 3000 }); s.on('connect', () => { s.destroy(); r(true); }); s.on('timeout', () => { s.destroy(); r(false); }); s.on('error', () => r(false)); }), da = u => fetch(u, { signal: AbortSignal.timeout(9000) }).then(() => true, () => false);
(async () => { const ip = process.argv[2]; const heim = await auf(ip, 22) || await auf(ip, 8420) || await da('http://' + ip + ':8420/') || await da('https://' + ip + '/'); console.log('heim=' + heim, 'netz=' + (await auf('1.1.1.1', 443) || await da('https://example.com/')), 'claude=' + await da('https://api.anthropic.com/')); })();
JS
)
  [[ "$x" == *"heim=false"* ]] && gut "Der Builder kommt nicht ins Heimnetz" || schlecht "Der Builder kommt ins Heimnetz"; [[ "$x" == *"netz=false"* ]] && gut "Der Builder kommt nicht frei ins Internet" || schlecht "Der Builder kommt frei ins Internet"; [[ "$x" == *"claude=true"* ]] && gut "Claude ist erreichbar" || schlecht "Claude ist nicht erreichbar"
  [ -f geheim/claude.json ] && gut "Ein Schlüssel für Claude liegt da" || offen "Claude ist noch nicht verbunden: ./heim.sh claude"
  x=$(find sicherungen/verlauf -name 'verlauf-*.tar.gz' -mtime -2 2>/dev/null | head -1); [ -n "$x" ] && gut "Die letzte Sicherung ist frisch" || offen "Noch keine Sicherung aus den letzten zwei Tagen"
  gut "Freier Speicher auf der Maschine: $(awk '/MemAvailable/{printf "%.1f", $2/1048576}' /proc/meminfo) GB"; [ "$FEHL" = 0 ] && sag "Alles in Ordnung." || { sag "Etwas stimmt nicht, siehe oben."; exit 1; }
}
https_geht() { local t; t=$(wert ADRESSE); t=${t#https://}; printf 'GET / HTTP/1.1\r\nHost: %s\r\nConnection: close\r\n\r\n' "$t" | timeout 10 openssl s_client -quiet -connect "$t" -CAfile zertifikat/gnista-builder.crt -verify_return_error -verify_ip "${t%:*}" 2>/dev/null | head -1 | grep -qE '^HTTP/1.1 [23]'; }
# Eigenes HTTPS: Das Stammzertifikat gilt nur für diese eine Adresse, für keine andere Seite. Sein Schlüssel bleibt in https-stamm und kommt in keinen Container
ausstellen() {
  local ip=$1 T; T=$(mktemp -d); mkdir -p https https-stamm zertifikat; chmod 700 https https-stamm; chown 1000:1000 https; chmod 755 zertifikat
  if [ ! -f https-stamm/schluessel.pem ] || [ "$(cat https-stamm/adresse 2>/dev/null)" != "$ip" ] || [ "$(endet https-stamm/stamm.pem || echo 0)" -lt 900 ]; then
    (umask 077; openssl ecparam -name prime256v1 -genkey -noout -out https-stamm/schluessel.pem)
    openssl req -x509 -new -sha256 -days 3650 -key https-stamm/schluessel.pem -subj "/CN=Gnista Builder $ip" -out https-stamm/stamm.pem -config <(printf '[req]\ndistinguished_name=dn\nx509_extensions=v3\n[dn]\n[v3]\nbasicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\nnameConstraints=critical,permitted;IP:%s/255.255.255.255,permitted;DNS:gnista-builder.home.arpa,permitted;email:gnista-builder.home.arpa\n' "$ip")
    echo "$ip" > https-stamm/adresse
  fi
  (umask 077; openssl ecparam -name prime256v1 -genkey -noout -out "$T/k.pem"); openssl req -new -key "$T/k.pem" -subj "/CN=Gnista Builder" -out "$T/a.csr"
  openssl x509 -req -sha256 -in "$T/a.csr" -CA https-stamm/stamm.pem -CAkey https-stamm/schluessel.pem -set_serial "0x$(openssl rand -hex 16 | sed 's/^./1/')" -days 800 -out "$T/z.pem" -extfile <(printf 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:%s\nauthorityKeyIdentifier=keyid\n' "$ip") 2>/dev/null
  openssl verify -CAfile https-stamm/stamm.pem "$T/z.pem" >/dev/null || aus "Das Zertifikat ließ sich nicht erstellen."
  install -o 1000 -g 1000 -m 600 "$T/k.pem" https/schluessel.pem; install -o 1000 -g 1000 -m 644 "$T/z.pem" https/zertifikat.pem; install -m 644 https-stamm/stamm.pem zertifikat/gnista-builder.crt; rm -rf "$T"
}
https_an() {
  wurzel https "$@"; command -v openssl >/dev/null || aus "Das Programm openssl fehlt. Unter Debian: apt install openssl"; local ip=${1:-}; [ -n "$ip" ] || ip=$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' || true)
  [[ "$ip" =~ ^(192\.168|10\.[0-9]{1,3}|172\.(1[6-9]|2[0-9]|3[01]))\.[0-9]{1,3}\.[0-9]{1,3}$ ]] || aus "Das ist keine Adresse aus dem Heimnetz. So geht es: ./heim.sh https 192.168.2.21"
  if [ "$(wert HTTPS)" != ja ] && command -v ss >/dev/null && ss -Hltn '( sport = :8443 or sport = :8444 )' | grep -q .; then aus "Anschluss 8443 oder 8444 ist auf dieser Maschine schon belegt. Ich ändere daran nichts. Sag im Chat Bescheid."; fi
  ausstellen "$ip"; setzen ADRESSE "https://$ip:8443"; setzen VORSCHAU "https://$ip:8444"; setzen HINTER_TOR ja; setzen HTTPS ja; starten; dc restart tuer >/dev/null 2>&1; local i; for i in 1 2 3 4 5 6 7 8; do https_geht && break; sleep 2; done; https_geht || aus "HTTPS antwortet nicht. Mehr dazu: ./heim.sh protokoll. Zurück geht es mit ./heim.sh https-aus"
  sag; sag "Der Builder ist jetzt im Heimnetz offen: https://$ip:8443"
  sag "Installier einmal auf PC und Handy das Zertifikat $PWD/zertifikat/gnista-builder.crt. Wie das geht, steht in README.md unter „Am Handy öffnen“."; sag "Fingerabdruck zum Vergleichen: $(openssl x509 -in zertifikat/gnista-builder.crt -noout -fingerprint -sha256 | cut -d= -f2)"
}
https_aus() { wurzel https-aus; setzen HTTPS nein; setzen HINTER_TOR nein; setzen ADRESSE http://localhost:8480; setzen VORSCHAU http://127.0.0.1:8480; starten; sag "Im Heimnetz ist nichts mehr offen. Der Builder geht nur noch über SSH: http://localhost:8480"; }
sichern() { wurzel sichern; docker exec gnista-builder-builder-1 node heim/builder/sicherung.js; sag "Verlauf: $PWD/sicherungen/verlauf"; sag "Schlüssel getrennt: $PWD/sicherungen/schluessel"; }
wiederherstellen() {
  wurzel wiederherstellen "$@"; local f=${1:-} alt; if [ -z "$f" ]; then sag "Welche Sicherung? Zum Beispiel: ./heim.sh wiederherstellen sicherungen/verlauf/…"; ls sicherungen/verlauf; exit 1; fi
  [ -f "$f" ] && [[ "$(basename "$f")" == verlauf-*.tar.gz ]] || aus "Das ist keine Sicherung des Verlaufs."; tar -tzf "$f" >/dev/null || aus "Die Datei ist beschädigt."
  alt="daten.vorher-$(date +%Y%m%d-%H%M%S)"; dc stop builder; mv daten "$alt"; mkdir -m 700 daten; tar -xzf "$f" -C daten --no-same-owner; ordner; dc up -d --no-build; gesund || aus "Der Builder startet nicht. Der vorige Stand liegt in $alt."; sag "Wiederhergestellt. Der vorige Stand liegt noch in $alt."
}
adresse() {
  wurzel adresse "$@"; local n='^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$'; [[ "${1:-}" =~ $n && "${2:-}" =~ $n && "$1" != "$2" ]] || aus "So geht es: ./heim.sh adresse builder.home.arpa vorschau.home.arpa"
  setzen ADRESSE "https://$1"; setzen VORSCHAU "https://$2"; setzen HINTER_TOR ja; setzen HTTPS nein; starten; sag "Eingetragen. Beide Namen muss dein HTTPS-Tor auf 127.0.0.1:8480 weiterreichen, siehe README.md."
}
aktualisieren() {
  wurzel aktualisieren; local wem b; wem=$(stat -c %U ..); docker image tag gnista-builder:heim gnista-builder:vorher; docker image tag gnista-pruefer:heim gnista-pruefer:vorher; b=$(runuser -u "$wem" -- git -C .. rev-parse HEAD); sichern
  runuser -u "$wem" -- git -C .. pull --ff-only || aus "Der neue Stand ließ sich nicht holen. Es bleibt alles, wie es ist."; if dc build && dc up -d --no-build && gesund; then docker image rm gnista-builder:vorher gnista-pruefer:vorher >/dev/null 2>&1 || true; docker image prune -f >/dev/null; sag "Auf dem neuesten Stand."; else
    sag "Der neue Stand startet nicht. Der vorige kommt zurück."; runuser -u "$wem" -- git -C .. reset -q --keep "$b"; docker image tag gnista-builder:vorher gnista-builder:heim; docker image tag gnista-pruefer:vorher gnista-pruefer:heim; dc up -d --no-build; gesund && sag "Der vorige Stand läuft wieder."; exit 1; fi
}
case "${1:-}" in
  einrichten) einrichten ;; passwort) passwort ;; claude) claude_zugang ;; starten) starten ;; pruefen) pruefen ;; sichern) sichern ;; aktualisieren) aktualisieren ;;
  stoppen) wurzel stoppen; dc stop; sag "Angehalten. Nach einem Neustart der Maschine bleibt er aus, bis du ./heim.sh starten eingibst." ;;
  protokoll) wurzel protokoll; dc logs --tail 80 ;; wiederherstellen) shift; wiederherstellen "$@" ;; adresse) shift; adresse "$@" ;;
  https) shift; https_an "$@" ;; https-aus) https_aus ;;
  *) cat <<'T'
./heim.sh einrichten       zum ersten Mal aufsetzen
./heim.sh claude           Claude verbinden (einmal im Jahr)
./heim.sh https            im Heimnetz öffnen, auch fürs Handy (https-aus nimmt es zurück)
./heim.sh passwort         Passwort ändern, alle Geräte melden sich neu an
./heim.sh pruefen          nachsehen, ob alles läuft und alles zu ist
./heim.sh starten | stoppen | protokoll
./heim.sh sichern          sofort sichern (passiert sonst jede Nacht um 3 Uhr)
./heim.sh wiederherstellen DATEI
./heim.sh aktualisieren    neue Version holen, bei Fehlern kommt die alte zurück
./heim.sh adresse builder.home.arpa vorschau.home.arpa   wenn ein Tor davor HTTPS macht
T
  ;;
esac
