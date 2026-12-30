FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:24-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321 DATA_DIR=/dati
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/data ./data
COPY --from=build /app/media ./media
COPY --from=build /app/news ./news
COPY --from=build /app/scripts/utenti.mjs ./scripts/utenti.mjs
COPY --from=build /app/src/lib/auth ./src/lib/auth
COPY --from=build /app/server.mjs /app/package.json ./
# Il processo non gira come root e può scrivere solo in /dati.
RUN mkdir /dati && chown node:node /dati
USER node
VOLUME /dati
EXPOSE 4321
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:4321/accedi/').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server.mjs"]
