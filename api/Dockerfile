# Registration API (Hono on Bun). Build from the repo root, since it imports ../lib:
# docker build -t natal-api -f api/Dockerfile .
FROM oven/bun:1.3.6
WORKDIR /app
COPY --chown=bun:bun package.json bun.lock bunfig.toml ./
COPY --chown=bun:bun api/package.json api/package.json
RUN bun install --frozen-lockfile --production --filter natal-api
COPY --chown=bun:bun tsconfig.json ./
COPY --chown=bun:bun lib lib
COPY --chown=bun:bun api api
WORKDIR /app/api
ENV NODE_ENV=production PORT=3001
USER bun
EXPOSE 3001
# Pending migrations run on every start (each one applies once).
CMD ["sh", "-c", "bun scripts/migrate.ts && exec bun src/index.ts"]
