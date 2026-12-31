#!/bin/sh
# Unsichtbarer Bildschirm und Electron. Die Sandbox von Chromium bleibt an: Fehlt sie, startet Electron gar nicht erst.
export HOME=/tmp XDG_CONFIG_HOME=/tmp/config XDG_CACHE_HOME=/tmp/cache DISPLAY=:7
mkdir -p /tmp/.X11-unix && rm -f /tmp/.X7-lock
Xvfb :7 -screen 0 1920x1200x24 -nolisten tcp >/dev/null 2>&1 &
i=0; while [ ! -e /tmp/.X11-unix/X7 ] && [ $i -lt 50 ]; do sleep 0.1; i=$((i + 1)); done
exec node_modules/electron/dist/electron --log-level=3 heim/pruefer/main.js
