# Wird von den anderen Skripten benutzt, nicht selbst starten.
HIER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; PAKET="$(dirname "$HIER")"; TECHNIK="$PAKET/technik"; EINST="$TECHNIK/.env"
sag(){ printf '\n  %s\n' "$*"; }
ende(){ printf '\n  %s\n\n' "$*" >&2; exit 1; }
frage(){ local a; [ -t 0 ] || return 1; read -r -p "  $1 (j/n) " a; [[ "$a" =~ ^[jJyY] ]]; }
# Eine Einstellung lesen oder setzen. Alles andere in der Datei bleibt, wie es ist
wert(){ [ -f "$EINST" ] || return 0; sed -n "s/^$1=//p" "$EINST" | tail -n 1 | tr -d '\r'; }
setze(){ local neu; neu="$(mktemp "$TECHNIK/.env.XXXXXX")"; { [ -f "$EINST" ] && grep -v "^$1=" "$EINST" || true; } > "$neu"; [ -s "$neu" ] && [ -n "$(tail -c1 "$neu")" ] && echo >> "$neu"; printf '%s=%s\n' "$1" "$2" >> "$neu"; chmod 600 "$neu"; mv "$neu" "$EINST"; }
mindestens(){ [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n 1)" = "$2" ]; }
pruefe_docker(){
  command -v docker >/dev/null || ende 'Docker fehlt auf dieser Maschine. Es muss zuerst eingerichtet werden (Docker Engine ab Version 28).'
  local a; if ! a="$(docker info -f '{{.ServerVersion}} {{.SecurityOptions}}' 2>&1)"; then
    case "$a" in *[Pp]ermission\ denied*) ende "Du darfst Docker noch nicht steuern. Starte es so: sudo bash $0";; *) ende 'Docker läuft gerade nicht. Versuch es mit: sudo systemctl start docker';; esac; fi
  VERSION="${a%% *}"; mindestens "$VERSION" 28.0.0 || ende "Docker ist zu alt ($VERSION). Ole braucht mindestens Version 28."
  case "$a" in *rootless*) ende 'Docker läuft hier ohne Systemrechte („rootless“). Damit kommt Ole nicht zurecht.';; esac
  a="$(docker compose version --short 2>/dev/null)" || ende 'Der Baustein „docker compose“ fehlt. Er heißt docker-compose-plugin.'
  mindestens "${a#v}" 2.33.1 || ende "„docker compose“ ist zu alt ($a). Ole braucht mindestens Version 2.33.1."
  docker buildx version >/dev/null 2>&1 || ende 'Der Baustein „docker buildx“ fehlt. Er heißt docker-buildx-plugin.'
}
# Nur in ein leeres Ole und Valv wird etwas hineingelegt, nie über etwas drüber
leer(){ local b
  [ -z "$(docker ps -aq --filter 'name=^gnista-leitung$')" ] || ende 'Hier laufen Ole und Valv schon. Eingepacktes kommt nur auf einen Server, auf dem noch nichts liegt. Es wurde nichts geändert. Schick Claude diese Meldung.'
  for b in $(docker volume ls -q | grep -E '^gnista-(daten|dateien|postgres|postgres-schluessel|pgs?-.+)$' || true); do ende "Hier liegen schon Daten von Ole und Valv ($b). Es wurde nichts überschrieben. Schick Claude diese Meldung."; done; }
# Mit denselben Kennzeichen, die „docker compose“ selbst vergibt, sonst wundert es sich später
band(){ case "$1" in gnista-daten|gnista-dateien) docker volume create --label com.docker.compose.project=smedja-valv --label "com.docker.compose.volume=${1#gnista-}" "$1" >/dev/null;; *) docker volume create "$1" >/dev/null;; esac; }
