# Smoke tests

Playwright drives the built web app, served by the real server, through the golden flows a user goes through:

| Spec                 | Flow                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `onboarding.spec.ts` | first run → rating → two moves in the guided builder → home lists them as due                 |
| `builder.spec.ts`    | add a repertoire, build 1.e4 e5 2.Nf3 Nc6 from explorer candidates, 3.Bc4 by dragging, browse |
| `practice.spec.ts`   | practice a due line: right moves, a wrong one (taken back, asked again at the end), summary   |
| `import.spec.ts`     | import pasted PGN, then a Lichess study URL, and browse the result                            |
| `games.spec.ts`      | set Lichess/Chess.com usernames, sync games, review an opening mistake, performance tab       |
| `settings.spec.ts`   | settings survive a reload; a repertoire exports as a PGN download                             |

## Running

```bash
scripts/run-tests.sh --e2e     # what CI runs (with --ci: retries 2)
pnpm smoke                     # the same, directly; add Playwright flags, e.g. --headed, --grep practice
```

`global-setup.ts` builds the web app (`apps/web/dist`) when it is missing or older than its sources. Each worker
then starts its own server (`helpers/chessbook-server.ts`): `apps/server/src/main.ts` under tsx on a free port, with
a temp SQLite file, never reading `.env.local` and without `LICHESS_TOKEN`. Its log is kept in
`test-results/server-w<worker>.log`; at teardown only that PID is stopped. Before each test the server is reset
through the API (repertoires back to the two defaults, default settings, onboarded unless the spec says
`test.use({ onboarded: false })`). Synced games and the explorer cache are not reset; the games spec syncs a player of
its own instead.

Reports: `report/` (HTML, never opened automatically) and `test-results/` (traces and screenshots of failures,
server logs).

## The external-services stub

Nothing reaches the internet. `stubs/external-services.ts` is one local HTTP server per worker standing in for:

| Env var given to the server | Stub prefix | Routes                                                                                         |
| --------------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `LICHESS_EXPLORER_URL`      | `/explorer` | `/lichess`, `/masters`, `/masters/pgn/:id`                                                     |
| `LICHESS_API_URL`           | `/lichess`  | `/api/cloud-eval`, `/api/study/:id[/:chapter].pgn`, `/api/games/user/:name`, `/api/user/:name` |
| `CHESSCOM_API_URL`          | `/chesscom` | `/pub/player/:name/games/archives`, `.../games/:yyyy/:mm`, `.../stats`                         |

Positions come from the server's recorded Lichess answers (`apps/server/src/infrastructure/repositories/__fixtures__/explorer/`);
an unrecorded position answers like Lichess does for one it doesn't know (no games, 404 cloud eval). Players, games and
the study (`https://lichess.org/study/e2eStudy`) are in `stubs/fixtures/`, shaped like the server's recorded
fixtures. The one player is `hero`; any `hero-…` username is that player renamed, so tests sync games of their own.
Tests can replace a route with `externalServices.override(method, path, handler)` (reset after each test).

Every test fails on a request the stub has no route for (answered 500 and logged), a browser request leaving
127.0.0.1, an uncaught page error or a `console.error` (allow some with `test.use({ consoleErrorAllowlist: [...] })`).

To drive the app by hand against the stub: `node --import ./apps/server/node_modules/tsx/dist/esm/index.mjs
smoke-tests/stubs/serve.ts 18555` prints the env vars to start the server with.
