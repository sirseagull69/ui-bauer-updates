#!/usr/bin/env bash
# Bringt Ole und Valv aus dem Ordner Sicherungen auf einen leeren Server zurück: Einstellungen, Code, Schlüssel und Datenbanken.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/gemeinsam.sh"
pruefe_docker
[ "$(id -u)" = 0 ] || ende "Starte es so: sudo bash $0"
cd "$TECHNIK"; leer
S="$(wert SICHERUNGEN)"; S="${S:-../Sicherungen}"; [ -d "$S/smedja-und-valv" ] || ende 'Im Ordner Sicherungen liegen keine gesicherten Einstellungen. Liegen sie auf dem NAS, starte vorher nas-zurueckholen.sh.'
S="$(cd "$S" && pwd -P)"; [ -n "$(wert ENDUNG)" ] || setze ENDUNG home.arpa
sag 'Das Programm wird vorbereitet ...'; docker compose build -q || ende 'Das Vorbereiten ging nicht. Schick Claude, was oben steht.'
band gnista-daten
docker run --rm --network none -e "ENDUNG=$(wert ENDUNG)" -v gnista-daten:/daten -v "$S:/sicherungen:ro" smedja-valv/leitung node umzug-lauf.js zurueckholen || { docker volume rm gnista-daten >/dev/null 2>&1 || true; ende 'Es wurde nichts zurückgeholt.'; }
sag 'Jetzt wird gestartet. Danach kommen die Datenbanken einzeln zurück, das siehst du auf der Startseite von Ole. Dort baust du auch alle Apps neu.'
echo '  Dein Passwort ist dasselbe wie vorher.'
exec bash "$HIER/start.sh"
