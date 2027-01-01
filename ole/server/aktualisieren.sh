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
aufheben "$ALT/technik/oberflaeche/gnista" || ende 'Die Gnista-Vorlage ließ sich nicht aufheben. Es wurde nichts geändert.'
if [ ! -s "$NEU/technik/oberflaeche/gnista/bundle.js" ]; then
  [ -s "$BRAUCHT" ] || ende 'Im neuen Paket steht nicht, welche Gnista-Vorlage dazugehört. Es wurde nichts geändert.'
  V="$VORLAGEN/$(kennung < "$BRAUCHT")"
  [ -d "$V" ] && [ "$(liste "$V")" = "$(cat "$BRAUCHT")" ] || ende 'Die passende Gnista-Vorlage liegt nicht auf diesem Server. Es wurde nichts geändert.'
  rm -rf "$NEU/technik/oberflaeche/gnista"; cp -R "$V" "$NEU/technik/oberflaeche/gnista"
fi

# Der Rückweg: die alten Dateien ohne Einstellungen, dazu das alte fertige Programm
WEG="$(dirname "$ALT")/vorher"; rm -rf "$WEG.neu"; mkdir -m 700 "$WEG.neu"
tar -C "$ALT" --exclude=./Sicherungen --exclude=./technik/.env --exclude=./Umzug -cf - ./technik ./server | tar -C "$WEG.neu" -xf -
rm -rf "$WEG"; mv "$WEG.neu" "$WEG"; UR="$(docker image inspect -f '{{.Id}}' "$BILD:vorher" 2>/dev/null || true)"; docker tag "$BILD" "$BILD:vorher"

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
  printf '\n%s\n' "$grund" >&2; ende 'Schick Claude dieses Fenster.'
fi
# Das vorvorige Programm braucht niemand mehr
[ -z "$UR" ] || docker image rm "$UR" >/dev/null 2>&1 || true
sag 'FERTIG. Die neue Version läuft.'
echo "  Lade Ole und Valv im Browser einmal neu. Der alte Stand liegt noch unter $WEG."; echo
