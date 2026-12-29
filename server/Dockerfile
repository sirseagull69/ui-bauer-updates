FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node *.js ./
COPY --chown=node:node web ./web
RUN mkdir /daten && chown node:node /daten
ENV NODE_ENV=production DATEN=/daten PORT=8080
USER node
VOLUME /daten
HEALTHCHECK --interval=30s --start-period=20s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/_gnista/gesund || exit 1
CMD ["node", "start.js"]
