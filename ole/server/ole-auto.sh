#!/bin/bash
# Holt neue Versionen von selbst: Ole und Valv und den Gnista Builder, beide aus demselben GitHub-Projekt. Ole und Valv liegen dort im Ordner ole.
# Liegt auf Debian als /usr/local/sbin/ole-auto und wird von systemd gestartet (nachts, ein paar Mal am Tag und sofort, wenn in Ole jemand darauf tippt).
# Von außen kommt niemand herein: Der Server fragt bei GitHub nach. Ole und Valv gelten nur mit der Unterschrift, deren Gegenstück hier steht.
set -uo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C.UTF-8 HOME=/root TZ=Europe/Berlin GIT_TERMINAL_PROMPT=0
umask 077
ZIEL=/srv/ole; EIGEN=$ZIEL/auto; TAUSCH=$ZIEL/update; ICH=/usr/local/sbin/ole-auto
QUELLE=https://github.com/sirseagull69/ui-bauer-updates.git; ORDNER=ole
UNTERSCHRIFT='ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBpnAHFmn4kB//5e+iX2UXj88eZxCoP5yicgHGdmXSz0'
# Nur für die Testumgebung
[ ! -f /etc/ole-auto-test ] || . /etc/ole-auto-test
GRUND=''

# ---- Was Ole anzeigt: je Teil eine kleine Datei mit Zeilen name=wert
lies(){ sed -n "s/^$2=//p" "$1" 2>/dev/null | head -n 1 | tr -d '\r'; }
sauber(){ tr -d '\000-\037' <<< "$1" | cut -c1-200; }
merke(){ local f="$TAUSCH/$1.txt" n="$TAUSCH/.$1.neu" k; shift   # merke ole stand=aktuell satz=... ; was nicht genannt ist, bleibt
  cp "$f" "$n" 2>/dev/null || : > "$n"
  for k in "$@"; do grep -v "^${k%%=*}=" "$n" > "$n.2" || true; printf '%s=%s\n' "${k%%=*}" "$(sauber "${k#*=}")" >> "$n.2"; mv "$n.2" "$n"; done
  mv "$n" "$f"; }
punkte(){ local f="$TAUSCH/$1.txt" z; grep -v '^punkt=' "$f" > "$f.2" || true; while IFS= read -r z; do [ -z "$z" ] || printf 'punkt=%s\n' "$(sauber "$z")"; done >> "$f.2"; mv "$f.2" "$f"; }
mal(){ [ "$(lies "$EIGEN/$1" was)" = "$2" ] && lies "$EIGEN/$1" mal || echo 0; }
daneben(){ printf 'was=%s\nmal=%s\n' "$2" "$(( $(mal "$1" "$2") + 1 ))" > "$EIGEN/$1.neu"; mv "$EIGEN/$1.neu" "$EIGEN/$1"; }

# ---- Ole und Valv
g(){ git -C "$EIGEN/quelle" "$@"; }
# Im Ordner liegt eine Liste aller Dateien mit Prüfsummen (server/siegel) und die Unterschrift darunter (server/siegel.sig). Es muss genau das daliegen, was in der Liste steht
echt(){ ( cd "$1" && [ -z "$(find . ! -type f ! -type d)" ] && ssh-keygen -q -Y verify -f "$EIGEN/unterschrift" -I ole -n ole-und-valv -s server/siegel.sig < server/siegel && find . -type f ! -path './server/siegel*' | sort | xargs -d '\n' sha256sum | cmp -s - server/siegel ) >/dev/null 2>&1; }
# Die Gnista-Vorlage ist nicht öffentlich und liegt nur hier, je Stand ein Ordner (siehe aktualisieren.sh). Braucht eine Version eine, die es hier noch nicht gibt, wartet sie, bis jemand die Datei in Ole hochlädt
VORLAGEN=$ZIEL/gnista; BRAUCHT=$ZIEL/neu/server/vorlage.txt
passt(){ [ -d "$1" ] && ( cd "$1" && find . -type f | sort | xargs -d '\n' sha256sum | cmp -s - "$BRAUCHT" ); }
vorlage_da(){ [ ! -f "$BRAUCHT" ] || passt "$VORLAGEN/$(sha256sum < "$BRAUCHT" | cut -c1-12)" || passt "$ZIEL/paket/technik/oberflaeche/gnista"; }
fehlt(){ [ "$(lies "$TAUSCH/ole.txt" vorlage)" = fehlt ]; }
# Angenommen wird nur, was Datei für Datei zur unterschriebenen Liste passt
vorlage_nehmen(){ local f="$EIGEN/vorlage" t h n gut=''
  rm -rf "$f"; [ -f "$TAUSCH/vorlage" ] && [ ! -L "$TAUSCH/vorlage" ] && mv "$TAUSCH/vorlage" "$f"; rm -rf "$TAUSCH/vorlage"; [ -f "$f" ] || return 1
  if ole_suchen && fehlt; then
    mkdir -p -m 700 "$VORLAGEN"; t="$(mktemp -d "$VORLAGEN/.neu.XXXXXX")"
    while read -r h n; do n="${n#./}"; [[ "$n" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || break; timeout 30 tar -xzOf "$f" "gnista/$n" 2>/dev/null | head -c 8000000 > "$t/$n"; done < "$BRAUCHT"
    if passt "$t"; then n="$VORLAGEN/$(sha256sum < "$BRAUCHT" | cut -c1-12)"; rm -rf "$n"; mv "$t" "$n"; gut=ja; else rm -rf "$t"; fi
    [ -n "$gut" ] && ole_suchen || merke ole satz='Diese Datei passt nicht zur neuen Version. Es wurde nichts geändert.'; fi
  rm -f "$f"; }
# Brach ein Update mittendrin ab, gilt weiter die Nummer davor, dann wird es noch einmal angesetzt
jetzt(){ local f="$ZIEL/vorher/server/fassung.txt"; [ -e "$ZIEL/unterbrochen" ] && [ -f "$f" ] || f="$ZIEL/paket/server/fassung.txt"; lies "$f" nummer; }
ole_suchen(){ local f n j art=aktuell
  GRUND=''
  [ -d "$EIGEN/quelle" ] || git init -q --bare "$EIGEN/quelle"
  if ! f="$(g fetch -q --no-tags --depth 1 "$QUELLE" +refs/heads/main:refs/ole/neu 2>&1)"; then
    case "$f" in *'could not read Username'*|*'not found'*|*'Authentication failed'*) GRUND='Das GitHub-Projekt ist noch nicht öffentlich.';; *"couldn't find remote ref"*) GRUND='Im GitHub-Projekt liegt noch keine Version.';; *) GRUND='GitHub antwortet gerade nicht.';; esac
  else
    rm -rf "$ZIEL/neu"; mkdir "$ZIEL/neu"
    if ! g archive "refs/ole/neu:$ORDNER" 2>/dev/null | tar -x --no-same-owner --no-same-permissions -C "$ZIEL/neu" 2>/dev/null; then GRUND='Im GitHub-Projekt liegt noch keine Version.'
    elif ! echt "$ZIEL/neu"; then GRUND='Die Unterschrift der neuen Version stimmt nicht. Es wurde nichts geändert.'
    else n="$(lies "$ZIEL/neu/server/fassung.txt" nummer)"; [[ "$n" =~ ^[0-9]{1,6}$ ]] || GRUND='Im GitHub-Projekt liegt keine lesbare Version.'; fi; fi
  j="$(jetzt)"; merke ole name='Ole und Valv' nummer="$j" datum="$(lies "$ZIEL/paket/server/fassung.txt" datum)" geprueft="$(date +%s)"
  # Zurück geht es nur, wenn eine ganze alte Version daliegt und die jetzige eine Nummer hat, die danach ausgelassen werden kann
  merke ole zurueck="$([ -n "$j" ] && [ -f "$ZIEL/vorher/server/aktualisieren.sh" ] && echo ja)"
  if [ -n "$GRUND" ]; then merke ole stand=fehler satz="$GRUND" vorlage= neu_nummer= neu_datum=; punkte ole </dev/null; return 1; fi
  if [ "$n" -gt "${j:-0}" ]; then art=neu; merke ole neu_nummer="$n" neu_datum="$(lies "$ZIEL/neu/server/fassung.txt" datum)"; sed -n 's/^neu=//p' "$ZIEL/neu/server/fassung.txt" | head -n 12 | punkte ole
  else merke ole neu_nummer= neu_datum=; punkte ole </dev/null; fi
  [ "$(mal kaputt-ole "$n")" != 0 ] && merke ole kaputt="$n" || merke ole kaputt=
  if [ $art = neu ] && ! vorlage_da; then merke ole vorlage=fehlt; else merke ole vorlage=; fi
  merke ole stand=$art satz=; }
ole_frei(){ ! docker exec gnista-leitung node -e 'fetch("http://127.0.0.1:8080/ruhig").then(r=>process.exit(r.status===409?0:1),()=>process.exit(1))' >/dev/null 2>&1; }
ole_holen(){ local n aus; n="$(lies "$TAUSCH/ole.txt" neu_nummer)"; [ -n "$n" ] && ! fehlt || return 0
  warte_frei ole_frei || { merke ole stand=neu satz='Gerade wird etwas gebaut oder gesichert. Versuch es gleich nochmal.'; return 1; }
  merke ole stand=laeuft satz='Das Update wird eingespielt.'
  aus="$(mktemp)"
  if bash "$ZIEL/neu/server/aktualisieren.sh" "$ZIEL/paket" </dev/null >"$aus" 2>&1; then
    merke ole seit="$(date +%s)"; rm -f "$EIGEN/kaputt-ole" "$EIGEN/erst"; echo "Ole und Valv: Version $n läuft."; selbst; rm -f "$aus"; ole_suchen
  else
    cat "$aus" >&2; rm -f "$aus"; daneben kaputt-ole "$n"; merke ole stand=fehler kaputt="$n" satz="Version $n ließ sich nicht einspielen. Die vorige Version ist von selbst zurück."; return 1; fi; }
ole_zurueck(){ local j; j="$(lies "$ZIEL/paket/server/fassung.txt" nummer)"
  [ -n "$j" ] && [ -f "$ZIEL/vorher/server/aktualisieren.sh" ] || { merke ole satz='Es gibt keine vorige Version.'; return 1; }
  warte_frei ole_frei || { merke ole satz='Gerade wird etwas gebaut oder gesichert. Versuch es gleich nochmal.'; return 1; }
  merke ole stand=laeuft satz='Die vorige Version kommt zurück.'
  # Erst wegkopieren: Beim Einspielen wird der Ordner vorher neu beschrieben. Diese Nummer kommt danach nicht mehr von selbst
  rm -rf "$ZIEL/neu"; cp -a "$ZIEL/vorher" "$ZIEL/neu"; mv "$ZIEL/paket/server/fassung.txt" "$EIGEN/fassung.txt"
  if bash "$ZIEL/neu/server/aktualisieren.sh" "$ZIEL/paket" </dev/null >&2; then echo "$j" > "$EIGEN/weg-ole"; rm -rf "$ZIEL/vorher" "$ZIEL/unterbrochen"; merke ole seit="$(date +%s)"; ole_suchen
  else cp "$EIGEN/fassung.txt" "$ZIEL/paket/server/"; merke ole stand=fehler satz='Das Zurückholen ging nicht. Es läuft die Version von eben.'; return 1; fi; }
# Dieses Skript erneuert sich mit, aber nur, wenn das neue auch lesen und prüfen kann
selbst(){ local n="$ZIEL/paket/server/ole-auto.sh"; [ -s "$n" ] && ! cmp -s "$n" "$ICH" || return 0
  bash -n "$n" && bash "$n" probe >/dev/null 2>&1 || { echo 'Das neue Update-Skript besteht die Probe nicht, das alte bleibt.' >&2; return 0; }
  install -m 755 "$n" "$ICH.neu" && mv "$ICH.neu" "$ICH" && "$ICH" dienst; }

# ---- Gnista Builder. Er bringt sein Update samt Rückweg selbst mit (heim.sh aktualisieren), hier wird nur nachgesehen und angestoßen
TEILE=(heim ':(glob)*.js' index.html package.json fonts schriften build/icon.png ':(exclude)heim/test' ':(exclude)heim/README.md' ':(exclude)main.js' ':(exclude)preload.js')
b(){ runuser -u "$(stat -c %U "$BUILDER")" -- env HOME="$(getent passwd "$(stat -c %U "$BUILDER")" | cut -d: -f6)" git -C "$BUILDER" "$@"; }
fassung_von(){ b show "$1:package.json" 2>/dev/null | sed -n 's/^ *"version": *"\([0-9.]*\)".*/\1/p' | head -n 1; }
tag_von(){ b log -1 --date=format-local:%d.%m.%Y --format=%cd "$1" -- "${TEILE[@]}" 2>/dev/null; }
# Wurde der Verlauf auf GitHub neu geschrieben, kennt er den Stand hier nicht mehr und jedes Update scheitert. Dann an denselben Stand im neuen Verlauf anknüpfen: gleich ist, wo alles außer dem Ordner ole übereinstimmt
ohne_ole(){ b ls-tree "$1" | grep -v $'\t'"$ORDNER\$"; }
anknuepfen(){ local c hier; b merge-base --is-ancestor HEAD "$1" && return 0; hier="$(ohne_ole HEAD)"; [ -n "$hier" ] || return 0
  for c in $(b rev-list -n 300 "$1"); do [ "$(ohne_ole "$c")" != "$hier" ] || { b reset -q --keep "$c" && echo "Gnista Builder: an den neuen Verlauf angeknüpft ($c)."; return 0; }; done; }
builder_suchen(){ local n
  # Wo er wohnt, weiß Docker: der Ordner heim, darüber liegt der Klon
  BUILDER="$(docker inspect gnista-builder-builder-1 -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' 2>/dev/null)"; BUILDER="${BUILDER%/heim}"
  [ -n "$BUILDER" ] && [ -d "$BUILDER/.git" ] && [ -f "$BUILDER/heim/heim.sh" ] || { rm -f "$TAUSCH/builder.txt"; return 1; }
  merke builder name='Gnista Builder' nummer="$(fassung_von HEAD)" datum="$(tag_von HEAD)" geprueft="$(date +%s)" zurueck=
  if ! b fetch -q --no-tags origin 2>/dev/null || ! n="$(b rev-parse '@{u}' 2>/dev/null)"; then merke builder stand=fehler satz='GitHub antwortet gerade nicht.' neu_nummer= neu_datum=; punkte builder </dev/null; return 1; fi
  anknuepfen "$n"
  [ "$(mal kaputt-builder "$n")" != 0 ] && merke builder kaputt="$(fassung_von "$n")" || merke builder kaputt=
  if [ "$(b rev-parse HEAD)" = "$n" ] || b diff --quiet HEAD "$n" -- "${TEILE[@]}"; then merke builder stand=aktuell satz= neu_nummer= neu_datum=; punkte builder </dev/null
  else merke builder stand=neu satz= neu_nummer="$(fassung_von "$n")" neu_datum="$(tag_von "$n")"; b log --no-merges --format=%s "HEAD..$n" -- "${TEILE[@]}" | head -n 6 | punkte builder; fi; }
builder_frei(){ [ ! -e "$BUILDER/heim/daten/rettung.json" ] && ! docker exec gnista-builder-builder-1 node -e 'const f=require("fs");process.exit(f.readdirSync("/proc").some(p=>{if(!/^\d+$/.test(p)||p==process.pid)return false;try{return /(^|[\/\0])claude(\0|$)/.test(f.readFileSync("/proc/"+p+"/cmdline","utf8"))}catch{return false}})?0:1)' >/dev/null 2>&1; }
builder_holen(){ local n; [ "$(lies "$TAUSCH/builder.txt" stand)" = neu ] || return 0; n="$(b rev-parse '@{u}')"
  [ -n "$(docker ps -q --filter name='^gnista-builder-builder-1$')" ] || { merke builder satz='Der Builder ist gerade aus. Starte ihn zuerst.'; return 1; }
  warte_frei builder_frei || { merke builder satz='Der Builder baut gerade etwas. Versuch es gleich nochmal.'; return 1; }
  merke builder stand=laeuft satz='Das Update wird eingespielt, das dauert ein paar Minuten.'
  if (umask 022; cd "$BUILDER/heim" && ./heim.sh aktualisieren) </dev/null >&2 && [ "$(b rev-parse HEAD)" = "$n" ]; then rm -f "$EIGEN/kaputt-builder"; merke builder seit="$(date +%s)"; echo 'Gnista Builder: neue Version läuft.'; builder_suchen
  else daneben kaputt-builder "$n"; merke builder stand=fehler kaputt="$(fassung_von "$n")" satz='Das Update ließ sich nicht einspielen. Die vorige Version ist von selbst zurück.'; return 1; fi; }

# ---- Ablauf
warte_frei(){ local i; for i in $(seq "${GEDULD:-40}"); do "$1" && return 0; sleep 15; done; return 1; }
von_selbst(){ [ "$(cat "$TAUSCH/auto" 2>/dev/null)" != aus ]; }
nachts(){ local h; h="${STUNDE:-$(date +%-H)}"; [ "$h" -ge 4 ] && [ "$h" -lt 6 ]; }
lauf(){ local w='' n r=0
  exec 9>/run/ole-auto.lock; flock -w 5000 9 || exit 1
  mkdir -p "$TAUSCH"
  if [ -e "$TAUSCH/wunsch" ]; then mv "$TAUSCH/wunsch" "$TAUSCH/dran"; w="$(head -c 40 "$TAUSCH/dran" | tr -d '\r\n')"; else rm -f "$TAUSCH/dran"; fi
  trap 'rm -f "$TAUSCH/dran"' EXIT
  case "$w" in
    suchen) ole_suchen; builder_suchen;;
    'holen ole') ole_suchen && ole_holen;;
    'holen builder') builder_suchen && builder_holen;;
    'zurueck ole') ole_zurueck;;
    vorlage) vorlage_nehmen;;
    *)
      # Beim allerersten Mal gleich, sonst nur nachts. Was zweimal nicht ging oder von Hand zurückgenommen wurde, kommt nicht von selbst
      if ole_suchen; then n="$(lies "$TAUSCH/ole.txt" neu_nummer)"
        if [ -n "$n" ] && { [ -e "$EIGEN/erst" ] || { von_selbst && nachts; }; } && [ "$(mal kaputt-ole "$n")" -lt 2 ] && [ "$(cat "$EIGEN/weg-ole" 2>/dev/null)" != "$n" ]; then ole_holen || r=1; fi; fi
      if builder_suchen && von_selbst && nachts && [ "$(lies "$TAUSCH/builder.txt" stand)" = neu ] && [ "$(mal kaputt-builder "$(b rev-parse '@{u}')")" -lt 2 ]; then builder_holen || r=1; fi;;
  esac
  return $r; }
dienst(){ local d=/etc/systemd/system
  printf '[Unit]\nDescription=Ole, Valv und Gnista Builder erneuern\nAfter=network-online.target docker.service\nWants=network-online.target\n[Service]\nType=oneshot\nExecStart=%s\nTimeoutStartSec=5400\nNice=5\n' "$ICH" > $d/ole-auto.service
  printf '[Unit]\nDescription=Nach Updates sehen\n[Timer]\nOnCalendar=*-*-* 04,05:05,35:00 Europe/Berlin\nOnCalendar=*-*-* 10,16,22:10:00 Europe/Berlin\nOnBootSec=5min\n[Install]\nWantedBy=timers.target\n' > $d/ole-auto.timer
  printf '[Unit]\nDescription=Sofort erneuern, wenn es in Ole jemand will\n[Path]\nPathExists=%s/wunsch\n[Install]\nWantedBy=paths.target\n' "$TAUSCH" > $d/ole-auto.path
  chmod 644 $d/ole-auto.*; systemctl daemon-reload; systemctl enable -q ole-auto.timer ole-auto.path; systemctl restart ole-auto.timer ole-auto.path; }
einrichten(){ local i w
  halt(){ printf '\n  HALT: %s\n  Schick Claude dieses Fenster.\n\n' "$*"; exit 1; }
  [ "$(id -u)" = 0 ] || halt 'Das braucht Verwalterrechte.'
  [ -f $ZIEL/paket/technik/.env ] || halt 'Ole liegt nicht unter /srv/ole/paket. Es wurde nichts geändert.'
  for w in git ssh-keygen docker systemctl; do command -v $w >/dev/null || halt "Auf Debian fehlt $w. Es wurde nichts geändert."; done
  mkdir -p -m 700 $EIGEN $TAUSCH; printf 'ole namespaces="ole-und-valv" %s\n' "$UNTERSCHRIFT" > $EIGEN/unterschrift
  [ "$0" -ef $ICH ] || install -m 755 "$0" $ICH
  [ -n "$(jetzt)" ] || : > $EIGEN/erst
  ole_suchen || true
  [ -z "$GRUND" ] || halt "$GRUND"
  dienst
  printf '\n  GitHub ist verbunden. Das Update wird eingespielt, das dauert ein paar Minuten ...\n'
  "$ICH" || { lies $TAUSCH/ole.txt satz; halt 'Das Einspielen ging nicht.'; }
  printf '\n  FERTIG. Es läuft Version %s. Ab jetzt geht alles von selbst, du kannst das Fenster zumachen.\n\n' "$(jetzt)"; }
case "${1:-}" in
  '') lauf;;
  einrichten) einrichten;;
  dienst) dienst;;
  probe) ole_suchen;;
  *) echo 'Das gibt es hier nicht.' >&2; exit 1;;
esac
