#!/usr/bin/env bash
# Richtet die zweite Kopie der Sicherungen auf dem NAS ein: bash nas-einrichten.sh /mnt/nas/ole
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/gemeinsam.sh"
pruefe_docker
O="${1:-}"; [ -n "$O" ] || ende "Sag dazu, wo das NAS auf dieser Maschine liegt, zum Beispiel: sudo bash $0 /mnt/nas/ole"
[ -d "$O" ] || ende "Den Ordner $O gibt es nicht. Ist das NAS an und verbunden?"
O="$(cd "$O" && pwd -P)"
[ "$(stat -c %d "$O")" != "$(stat -c %d /)" ] || [ "${2:-}" = --trotzdem ] || ende "$O liegt auf der Platte dieser Maschine und nicht auf dem NAS. Das NAS ist vermutlich nicht verbunden. Es wurde nichts geändert."
[ -t 0 ] || ende 'Bitte direkt in einem Fenster starten, sonst siehst du den Schlüssel nicht.'
docker image inspect smedja-valv/leitung >/dev/null 2>&1 || ende 'Starte zuerst einmal start.sh.'
touch "$O/.smedja-nas" || ende "In $O darf hier niemand schreiben."
SCHLOSS="$(wert NAS_SCHLUESSEL)"
if [ -n "$SCHLOSS" ] && ! frage 'Es gibt schon einen Schlüssel. Einen neuen machen? Alte Kopien öffnet weiter nur der alte.'; then sag 'Der alte Schlüssel gilt weiter.'
else
  G="$(docker run --rm --network none smedja-valv/leitung age-keygen 2>/dev/null)"; K="$(printf '%s\n' "$G" | grep '^AGE-SECRET-KEY-')"; SCHLOSS="$(printf '%s\n' "$G" | sed -n 's/^# public key: //p')"
  [ -n "$K" ] && [ -n "$SCHLOSS" ] || ende 'Der Schlüssel ließ sich nicht erzeugen.'
  sag 'Das ist dein Schlüssel für die Kopien auf dem NAS. Er wird nur jetzt gezeigt und nirgends gespeichert:'
  printf '\n  %s\n' "$K"
  sag '1. Kopier die ganze Zeile in deinen Passwort-Manager oder schreib sie auf Papier.'
  echo '  2. Bewahr sie nicht auf diesem Server und nicht auf dem NAS auf.'
  echo '  3. Schick sie niemandem, auch nicht Claude. Ohne sie lassen sich die Kopien nicht öffnen.'; echo
  while :; do read -r -p '  Zur Kontrolle: Tipp die letzten 6 Zeichen aus deiner Notiz ab: ' x; [ "${x^^}" != "${K: -6}" ] || break; echo '  Das stimmt noch nicht. Schau nochmal in deine Notiz.'; done
  unset K G
fi
setze NAS_ORDNER "$O"; setze NAS_SCHLUESSEL "$SCHLOSS"
sag 'Eingetragen. Ole startet damit neu.'
exec bash "$HIER/start.sh"
