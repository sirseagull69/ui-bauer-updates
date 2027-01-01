#!/usr/bin/env bash
# Packt die Umzugsdatei vom PC auf diesem Server aus und startet danach alles. Geht nur, solange hier noch nichts liegt.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/gemeinsam.sh"
pruefe_docker
[ "$(id -u)" = 0 ] || ende "Starte es so: sudo bash $0 Umzug_....tar.gz"
F="${1:-}"; [ -f "$F" ] || ende "Sag dazu, wo die Umzugsdatei liegt, zum Beispiel: sudo bash $0 /root/Umzug_2027-01-15_10-00.tar.gz"
F="$(realpath "$F")"; cd "$TECHNIK"
leer

sag 'Das Programm wird vorbereitet. Beim ersten Mal dauert das ein paar Minuten ...'
docker compose build -q || ende 'Das Vorbereiten ging nicht. Schick Claude, was oben steht.'
sag 'Die Umzugsdatei wird geprüft ...'
p=(); [ ! -f "$F.sha256" ] || p=(-v "$F.sha256:/ein.sha256:ro")
liste="$(docker run --rm --network none -v "$F:/ein.tar.gz:ro" "${p[@]}" smedja-valv/leitung node umzug-lauf.js pruefen)" || ende 'Es wurde nichts geändert.'

# Vom PC kommen nur die Grenzen mit. Tür, Endung und Ordner sind auf dem Server anders
while read -r z; do [ -z "$z" ] || [ -n "$(wert "${z%%=*}")" ] || setze "${z%%=*}" "${z#*=}"; done < <(sed -n 's/^EIN //p' <<< "$liste")
[ -n "$(wert ENDUNG)" ] || setze ENDUNG home.arpa
S="$(wert SICHERUNGEN)"; S="${S:-../Sicherungen}"; mkdir -p "$S"; S="$(cd "$S" && pwd -P)"

mapfile -t baender < <(sed -n 's/^BAND //p' <<< "$liste"); v=()
for b in "${baender[@]}"; do band "$b"; v+=(-v "$b:/u/volumes/$b"); done
sag 'Es wird ausgepackt. Das kann ein paar Minuten dauern ...'
if ! docker run --rm --network none -e "ENDUNG=$(wert ENDUNG)" "${v[@]}" -v "$S:/u/sicherungen" -v "$F:/ein.tar.gz:ro" smedja-valv/leitung node umzug-lauf.js auspacken; then
  # Nur wegräumen, was dieses Skript gerade selbst angelegt hat
  docker volume rm "${baender[@]}" >/dev/null 2>&1 || true; ende 'Das Auspacken ging nicht, das Halbfertige ist wieder weg. Auf dem PC ist alles unverändert.'; fi
sag 'Ausgepackt. Jetzt wird gestartet, und jede Datenbank wird mit dem PC verglichen. Das Ergebnis steht danach auf der Startseite von Ole.'
echo '  Dort baust du mit einem Klick auch alle Apps neu.'
echo '  Der PC bleibt mindestens zwei Wochen dein Rückweg: Lass Ole und Valv dort aus und lösch nichts.'
echo '  Die Umzugsdatei selbst löschst du überall, sobald hier alles stimmt. Darin stehen alle Passwörter.'
exec bash "$HIER/start.sh"
