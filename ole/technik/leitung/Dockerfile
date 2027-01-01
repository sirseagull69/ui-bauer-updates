FROM docker:29-cli AS docker
FROM node:24-slim
ENV NODE_ENV=production BUILDX_CONFIG=/daten/buildx
COPY --from=docker /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx
# Ohne diese Liste traut buildx keiner Adresse im Netz und kann kein Grundbild laden
COPY --from=docker /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
# age verschlüsselt die zweite Kopie der Sicherungen. openssl und iptables braucht nur der Server, für Zertifikate und die Sperre zum Heimnetz. attr liest beim Umzug die Angaben an den Dateien
RUN apt-get update && apt-get install -y --no-install-recommends age attr openssl iptables && rm -rf /var/lib/apt/lists/*
WORKDIR /leitung
COPY leitung/package.json leitung/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY leitung/*.js ./
COPY leitung/foto ./foto
COPY oberflaeche /oberflaeche
CMD ["node", "server.js"]
