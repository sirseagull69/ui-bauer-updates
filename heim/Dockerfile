# Zwei Abbilder aus einer Datei. Gebaut wird im Hauptordner: docker build -f heim/Dockerfile --target builder .
FROM node:24.24.0-trixie-slim AS basis
WORKDIR /app
ENV NODE_ENV=production
RUN mkdir /verbindung && chown node:node /verbindung

# Oberfläche, Anmeldung, Ablauf und Claude Code. Dasselbe Abbild dient auch als Tür
FROM basis AS builder
# Feste Version, Selbstaktualisierung aus: Neue Versionen kommen mit dem Paket, nachdem sie getestet sind
ARG CLAUDE_CODE=2.1.358
RUN npm install -g --no-audit --no-fund @anthropic-ai/claude-code@${CLAUDE_CODE} && claude --version | grep -F "${CLAUDE_CODE}" && npm cache clean --force
COPY heim/builder/package.json heim/builder/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY package.json index.html engine.js punkte.js pruefzettel.js styles.js schriften.js antworten.js turbo.js online.js runner.js fotos.js altseite.js schutz.js ./
COPY fonts ./fonts
COPY schriften ./schriften
COPY start ./start
COPY build/icon.png ./build/icon.png
COPY heim/builder ./heim/builder
COPY heim/web ./heim/web
ENV DISABLE_AUTOUPDATER=1 CLAUDE_CONFIG_DIR=/tmp/claude LAUSCHEN=0.0.0.0
USER node
HEALTHCHECK --interval=30s --start-period=20s --timeout=5s CMD ["node", "-e", "fetch('http://127.0.0.1:8480/gesund').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "heim/builder/server.js"]

FROM basis AS electron
COPY heim/pruefer/package.json heim/pruefer/package-lock.json ./
RUN npm ci --no-audit --no-fund && node node_modules/electron/install.js && test -x node_modules/electron/dist/electron && rm -f node_modules/electron/dist/chrome-sandbox

# inspector.js in Electron, mit unsichtbarem Bildschirm. Schriften mit denselben Maßen wie unter Windows (Arial, Times, Courier, Georgia-ähnlich, Emojis)
FROM basis AS pruefer
RUN apt-get update && apt-get install -y --no-install-recommends xvfb xauth libgtk-3-0t64 libnss3 libasound2t64 libgbm1 libxss1 libxtst6 libdrm2 fontconfig fonts-liberation fonts-crosextra-carlito fonts-crosextra-caladea fonts-open-sans fonts-inconsolata fonts-noto-color-emoji fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
COPY heim/pruefer/schriften.conf /etc/fonts/local.conf
RUN fc-cache -f
COPY --from=electron /app/node_modules ./node_modules
COPY package.json inspector.js punkte.js schutz.js ./
COPY heim/pruefer ./heim/pruefer
USER node
HEALTHCHECK --interval=30s --start-period=30s --timeout=10s CMD ["node", "-e", "require('http').get({socketPath:'/verbindung/pruefer.sock',path:'/gesund'},r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"]
CMD ["sh", "heim/pruefer/start.sh"]
