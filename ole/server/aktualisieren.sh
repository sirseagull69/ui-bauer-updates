#!/usr/bin/env bash
# Spielt eine neue Version von Ole und Valv ein. Liegt im neuen Paket und wird von dort gestartet:
# sudo bash /srv/ole/neu/server/aktualisieren.sh /srv/ole/paket
# Daten, Sicherungen und Einstellungen (technik/.env) werden nicht angefasst. Geht etwas schief, kommt der alte Stand von selbst zurück.
set -euo pipefail
NEU="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
. "$NEU/server/gemeinsam.sh"
[ "$(id -u)" = 0 ] || ende "Starte es so: sudo bash $0"
ALT="$(realpath -m "${1:-/srv/ole/paket}")"; BILD=smedja-valv/leitung
[ -f "$ALT/technik/.env" ] && [ -f "$ALT/server/start.sh" ] || ende "Unter $ALT liegen Ole und Valv nicht. Es wurde nichts geändert."
[ "$ALT" != "$NEU" ] || ende 'Das neue Paket liegt genau dort, wo das alte liegt. Es wurde nichts geändert.'
for f in technik/leitung/server.js technik/oberflaeche/app.js technik/compose.yml technik/compose.server.yml technik/tor/start.json server/start.sh; do [ -s "$NEU/$f" ] || ende "Im neuen Paket fehlt $f. Es wurde nichts geändert."; done
pruefe_docker
docker image inspect "$BILD" >/dev/null 2>&1 || ende 'Ole läuft hier noch nicht. Es wurde nichts geändert.'

# Die Gnista-Vorlage (technik/oberflaeche/gnista) liegt nicht im Paket, sie ist nicht öffentlich. Der Server hebt jede, die er hatte, unter /srv/ole/gnista/<Kennung> auf.
# Welche zu einem Paket gehört, steht mit Prüfsummen in server/vorlage.txt. Alte Pakete und der Ordner vorher bringen ihre eigene mit
VORLAGEN="$(dirname "$ALT")/gnista"; BRAUCHT="$NEU/server/vorlage.txt"
liste(){ (cd "$1" && find . -type f | LC_ALL=C sort | xargs -d '\n' sha256sum); }
kennung(){ sha256sum | cut -c1-12; }
aufheben(){ local k; [ -s "$1/bundle.js" ] || return 0; k="$(liste "$1" | kennung)"
  [ "$(liste "$VORLAGEN/$k" 2>/dev/null)" != "$(liste "$1")" ] || return 0
  mkdir -p -m 700 "$VORLAGEN"; rm -rf "$VORLAGEN/.neu" "${VORLAGEN:?}/$k"; cp -R "$1" "$VORLAGEN/.neu" && [ "$(liste "$VORLAGEN/.neu")" = "$(liste "$1")" ] && mv "$VORLAGEN/.neu" "$VORLAGEN/$k"; }
# Bis Version 24 gibt es in Ole keinen Knopf für eine neue Vorlage. Dann kommt zuerst die 26, sie läuft noch mit der alten Vorlage und kann die neue annehmen. Auch sie zählt nur mit Unterschrift
DIENST=/usr/local/sbin/ole-auto
zwischenschritt(){ local e z q c=bf869d450648eac99935ae17c7a084ea8a3ca827; e="$(dirname "$ALT")/auto"; z="$(dirname "$ALT")/zwischen"; q="$(sed -n 's/^QUELLE=\([^;]*\);.*/\1/p' "$NEU/server/ole-auto.sh" | head -n 1)"
  sag 'Zuerst kommt Version 26, danach nimmt Ole die neue Gnista-Vorlage an.'
  rm -rf "$z"; mkdir -m 700 "$z"; git -C "$e/quelle" fetch -q --no-tags --depth 1 "$q" "$c" || ende 'GitHub antwortet gerade nicht. Es wurde nichts geändert.'
  git -C "$e/quelle" archive "$c:ole" | tar -x --no-same-owner --no-same-permissions -C "$z"
  ( cd "$z" && [ -z "$(find . ! -type f ! -type d)" ] && ssh-keygen -q -Y verify -f "$e/unterschrift" -I ole -n ole-und-valv -s server/siegel.sig < server/siegel && find . -type f ! -path './server/siegel*' | LC_ALL=C sort | xargs -d '\n' sha256sum | cmp -s - server/siegel ) >/dev/null 2>&1 || ende 'Die Unterschrift von Version 26 stimmt nicht. Es wurde nichts geändert.'
  exec bash "$z/server/aktualisieren.sh" "$ALT"; }
aufheben "$ALT/technik/oberflaeche/gnista" || ende 'Die Gnista-Vorlage ließ sich nicht aufheben. Es wurde nichts geändert.'
if [ ! -s "$NEU/technik/oberflaeche/gnista/bundle.js" ]; then
  [ -s "$BRAUCHT" ] || ende 'Im neuen Paket steht nicht, welche Gnista-Vorlage dazugehört. Es wurde nichts geändert.'
  V="$VORLAGEN/$(kennung < "$BRAUCHT")"
  if ! { [ -d "$V" ] && [ "$(liste "$V")" = "$(cat "$BRAUCHT")" ]; } && [ -f "$DIENST" ] && ! grep -q vorlage_nehmen "$DIENST"; then zwischenschritt; fi
  [ -d "$V" ] && [ "$(liste "$V")" = "$(cat "$BRAUCHT")" ] || ende 'Die passende Gnista-Vorlage liegt nicht auf diesem Server. Es wurde nichts geändert.'
  rm -rf "$NEU/technik/oberflaeche/gnista"; cp -R "$V" "$NEU/technik/oberflaeche/gnista"
fi

# Der Rückweg: die alten Dateien ohne Einstellungen, dazu das alte fertige Programm
# Brach das letzte Mal mittendrin ab, etwa durch Stromausfall, ist der Ordner vorher noch der gute Stand und bleibt
WEG="$(dirname "$ALT")/vorher"; MITTEN="$(dirname "$ALT")/unterbrochen"; UR=''
if [ -e "$MITTEN" ] && [ -f "$WEG/server/start.sh" ]; then sag 'Das letzte Update brach mittendrin ab. Es wird neu angesetzt.'; else
rm -rf "$WEG.neu"; mkdir -m 700 "$WEG.neu"
tar -C "$ALT" --exclude=./Sicherungen --exclude=./technik/.env --exclude=./Umzug -cf - ./technik ./server | tar -C "$WEG.neu" -xf -
rm -rf "$WEG"; mv "$WEG.neu" "$WEG"; UR="$(docker image inspect -f '{{.Id}}' "$BILD:vorher" 2>/dev/null || true)"; docker tag "$BILD" "$BILD:vorher"; : > "$MITTEN"; fi

# Zwei Ordner werden ganz ersetzt, damit nichts Altes liegen bleibt. Der Rest wird überschrieben
einsetzen(){ local d
  for d in leitung oberflaeche; do rm -rf "$ALT/technik/$d"; cp -R "$1/technik/$d" "$ALT/technik/$d"; done
  cp "$1/technik/"*.yml "$1/technik/.dockerignore" "$ALT/technik/"; cp "$1/technik/tor/start.json" "$ALT/technik/tor/start.json"; cp "$1/server/"* "$ALT/server/"; }
# Links zum Aufschließen gehören nicht in dieses Fenster, man ist ja schon angemeldet
PROTOKOLL="$(mktemp)"; trap 'rm -f "$PROTOKOLL"' EXIT
starten(){ bash "$ALT/server/start.sh" </dev/null >"$PROTOKOLL" 2>&1; }
# Läuft wirklich genau das, was im Paket liegt? Verglichen wird alles, was Ole ausliefert und ausführt
SUMME='cd "$1" && sha256sum ./*.js && cd "$2" && find . -type f | LC_ALL=C sort | xargs -d "\n" sha256sum'
drin(){ docker exec gnista-leitung sh -c "$SUMME" sh /leitung /oberflaeche; }
soll(){ sh -c "$SUMME" sh "$1/technik/leitung" "$1/technik/oberflaeche"; }

sag 'Der alte Stand ist aufgehoben. Das Update wird eingespielt, das dauert ein, zwei Minuten ...'
grund=''
einsetzen "$NEU" || grund='Die Dateien ließen sich nicht ersetzen.'
if [ -z "$grund" ]; then starten || grund="$(grep -v 'karte=' "$PROTOKOLL" | tail -n 12)"; fi
if [ -z "$grund" ] && [ "$(drin)" != "$(soll "$NEU")" ]; then grund="Es läuft noch der alte Stand. $(grep -v 'karte=' "$PROTOKOLL" | tail -n 30)"; fi
if [ -n "$grund" ]; then
  sag 'Das hat nicht geklappt, der alte Stand kommt zurück ...'
  einsetzen "$WEG"; docker tag "$BILD:vorher" "$BILD"
  if starten && [ "$(drin)" = "$(soll "$WEG")" ]; then sag 'Der alte Stand läuft wieder, deine Daten sind unverändert.'; else sag 'Auch der alte Stand startet gerade nicht. Deine Daten sind unverändert. Lass alles so stehen.'; fi
  rm -f "$MITTEN"; printf '\n%s\n' "$grund" >&2; ende 'Schick Claude dieses Fenster.'
fi
rm -f "$MITTEN"
rm -rf "$(dirname "$ALT")/zwischen"
# Das vorvorige Programm braucht niemand mehr
[ -z "$UR" ] || docker image rm "$UR" >/dev/null 2>&1 || true
sag 'FERTIG. Die neue Version läuft.'
echo "  Lade Ole und Valv im Browser einmal neu. Der alte Stand liegt noch unter $WEG."; echo
