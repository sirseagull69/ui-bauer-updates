#!/usr/bin/env bash
# Hält Ole, Valv und alle Apps an. Daten bleiben da. Sie bleiben aus, bis du start.sh startest.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/gemeinsam.sh"
pruefe_docker
sag 'Ole, Valv und deine Apps werden angehalten ...'
# Zuerst die Leitung, damit sie nichts wieder startet
[ -z "$(docker ps -q --filter 'name=^gnista-leitung$')" ] || docker stop -t 30 gnista-leitung >/dev/null
# Dann Apps, Dienste und Tor, zuletzt der alte gemeinsame Server, falls es ihn noch gibt. Datenbanken bekommen eine Minute, um alles aufzuschreiben
mapfile -t l < <(docker ps -q --filter 'name=^smedja-' --filter 'name=^valv-' --filter 'name=^gnista-tor$' --filter 'name=^gnista-handy$' --filter 'name=^buildx_buildkit_smedja')
[ "${#l[@]}" -eq 0 ] || docker stop -t 60 "${l[@]}" >/dev/null
[ -z "$(docker ps -q --filter 'name=^gnista-db$')" ] || docker stop -t 60 gnista-db >/dev/null
sag 'Alles aus. Deine Daten bleiben da.'; echo
