#!/usr/bin/env bash
# Holt Sicherungen vom NAS zurück in den Ordner Sicherungen. Danach in Valv auf „Einlesen“ klicken.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/gemeinsam.sh"
pruefe_docker
O="${1:-$(wert NAS_ORDNER)}"; [ -n "$O" ] || ende "Sag dazu, wo das NAS liegt, zum Beispiel: sudo bash $0 /mnt/nas/ole"
[ -f "$O/.smedja-nas" ] || ende "In $O liegen keine Kopien von Ole, oder das NAS ist gerade nicht verbunden."
S="$(wert SICHERUNGEN)"; S="${S:-../Sicherungen}"; cd "$TECHNIK"; mkdir -p "$S"; chmod 700 "$S"; S="$(cd "$S" && pwd -P)"
docker image inspect smedja-valv/leitung >/dev/null 2>&1 || { sag 'Das Programm wird vorbereitet ...'; docker compose build -q || ende 'Das Vorbereiten ging nicht. Schick Claude, was oben steht.'; }
sag 'Tipp oder füg deinen Schlüssel ein (beginnt mit AGE-SECRET-KEY-). Man sieht ihn dabei nicht.'
read -rs -p '  Schlüssel: ' K; echo; K="$(printf %s "$K" | tr -d '[:space:]')"
[[ "$K" =~ ^AGE-SECRET-KEY-1[0-9A-Z]+$ ]] || ende 'Das ist kein vollständiger Schlüssel. Kopier die ganze Zeile.'
# Von jeder Datenbank der neueste Stand, was schon da ist bleibt. Der Schlüssel geht nur über die Eingabe hinein und steht nirgends
printf '%s\n' "$K" | docker run --rm -i --network none --mount "type=bind,src=$O,dst=/nas,readonly" --mount "type=bind,src=$S,dst=/ziel" smedja-valv/leitung bash -c '
  set -uo pipefail; umask 077; read -r K; n=0; schlecht=0
  for d in /nas/*/; do k="$(basename "$d")"; f="$(ls "$d" | grep -E "^[0-9]{4}(-[0-9]{2}){2}_[0-9]{2}(-[0-9]{2}){2}\.tar\.age$" | sort | tail -n 1)"; [ -n "$f" ] || continue; w="${f%.tar.age}"
    if [ -d "/ziel/$k/$w" ]; then echo "  Schon da: $k, $w"; continue; fi
    t="$(mktemp -d /ziel/.holen-XXXXXX)"
    if age -d -i <(printf "%s\n" "$K") "$d$f" 2>/dev/null | tar --no-same-owner -xf - -C "$t" 2>/dev/null && [ -f "$t/$w/info.json" ]; then mkdir -p "/ziel/$k"; mv "$t/$w" "/ziel/$k/$w"; echo "  Geholt: $k, $w"; n=$((n+1)); else echo "  Ging nicht: $k, $w"; schlecht=$((schlecht+1)); fi; rm -rf "$t"
  done; [ "$n" -gt 0 ] || [ "$schlecht" -gt 0 ] || echo "  Es gibt nichts Neues zu holen."; [ "$schlecht" = 0 ]' || ende 'Nicht alles ließ sich öffnen. Meist passt der Schlüssel nicht zu diesen Kopien.'
sag 'Fertig. Ist der Server noch ganz leer, bringt alles-zurueckholen.sh jetzt alles zurück. Sonst stehen die Datenbanken in Valv unten auf der Startseite zum Einlesen bereit.'; echo
