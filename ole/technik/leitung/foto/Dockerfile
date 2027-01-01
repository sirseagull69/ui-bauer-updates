# Macht Bilder von fertigen Apps, einmal wie am Computer, einmal wie am Handy. Läuft nur kurz und ist danach wieder weg
FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium-headless-shell fonts-liberation fonts-noto-color-emoji && rm -rf /var/lib/apt/lists/*
COPY foto.mjs /foto.mjs
USER node
CMD ["node", "/foto.mjs"]
