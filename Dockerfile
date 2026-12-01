FROM docker.io/library/node:22-bookworm-slim AS build
# Toolchain for better-sqlite3, in case no prebuilt binary matches the platform.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
# Manifests first, so a source-only change reuses the cached dependency layer.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @chessbook/web build

FROM docker.io/library/node:22-bookworm-slim AS runtime
# stockfish: server-side evals when Lichess cloud eval has no answer.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates gosu tini stockfish \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app /app
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

WORKDIR /app/apps/server

# /data holds the SQLite database (repertoires, reviews, caches): mount it to persist everything.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4317 \
    DATABASE_PATH=/data/chessbook.sqlite \
    STOCKFISH_PATH=/usr/games/stockfish

EXPOSE 4317
VOLUME ["/data"]

# tini as PID 1 forwards signals and reaps the stockfish processes.
ENTRYPOINT ["tini", "--", "docker-entrypoint.sh"]
CMD ["node_modules/.bin/tsx", "src/main.ts"]
