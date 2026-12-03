# Chessbook local

Local browser clone of chessbook.com (opening repertoire builder + spaced-repetition trainer). Spec and work
packages: `PLAN.md` — read the sections for your work package before coding.

## Commands
- `pnpm install` — first thing in a fresh worktree
- `pnpm dev` — server :4317 + web :5173 (Vite proxies `/api`)
- `pnpm check` — typecheck + eslint + vitest; must be green before every commit
- `scripts/run-tests.sh --all` — every suite, compact output (`--lint --unit --web --e2e --coverage --ci`, `--help`)
- `scripts/run-tests.sh --mutation` — StrykerJS over the domain code (incremental, slow, not in `--all`; report in `reports/mutation/`)
- `npx prettier --write <files>` — format what you touched

## Layout
- `packages/domain` — Zod schemas/types/errors shared by server and web + pure chess helpers (`chess/position.ts`).
  Import concrete files: `@chessbook/domain/chess/epd`. No barrels.
- `apps/server` — Hono + Kysely/better-sqlite3. `src/main.ts` composition root, `application/http/*` routers,
  `domain/` pure logic + `domain/services/` use cases, `infrastructure/repositories/` ports + implementations,
  `infrastructure/testing/` hand-written fakes, `infrastructure/shared/` db/clock/ids/rate limiter.
- `apps/web` — Vite + React 19, react-router, TanStack Query, typed `hono/client` (`src/api/http.ts`), CSS modules
  using tokens from `src/theme.css`, URLs only via `src/routes.ts`. Layout per the frontend conventions: `api/`
  (only caller of the client), `queries/`, `screens/<x>-screen.tsx`, `components/{ui,<feature>}/`, `hooks/`, `lib/`
  (pure), `adapters/` (browser-API wrappers: audio, Stockfish worker), `test-support/`.

## Rules
- Follow `~/.claude/skills/typescript-architect/SKILL.md` (layers, naming, `Result` for domain errors, real SQLite in
  tests via `testDatabase()`, hand-written fakes, no `vi.mock`, `it('should …')`). Reference slice: settings
  (`settings-manager.ts`, `http/settings.ts`, `http/settings.test.ts`).
- Positions are keyed by normalised EPD; moves stored as standard UCI (castling `e1g1`). Use `chess/position.ts`.
- Web tests: `inProcessApi()` (`apps/web/src/test-support/in-process-api.ts`) serves `fetch` from the real server app
  (`createTestApp`) with seed/read helpers, `failRoute`, `delayRoute`, `requestsTo`; `renderScreen()`/`renderApp()` add
  the providers (`test-support/render.tsx`); `test-support/` also has board gestures, fake time, factories and a fake AudioContext.
- Tests never hit the network. Record fixtures (JSON) under the owning module's `__fixtures__/`.
- The Lichess token is in `.env.local` at the repo root (`LICHESS_TOKEN`, gitignored). Never commit,
  print or log it.
- Commits: conventional commits, no Claude/AI attribution or co-author trailers.
- Stay inside the files your work package owns; if a shared contract (`packages/domain`, `app.ts`, `main.ts`,
  migrations) must change, make the minimal additive change and call it out in your report.

## Running the real app isolated
`pnpm dev` and `pnpm start` are the developer's (ports 4317/5173, `data/`, `.env.local`): never use them to check a
change. Serve the built web app from the server instead, on a free port, with a temp database and the smoke suite's
stub of Lichess and Chess.com (`smoke-tests/README.md`). From the repo root, in one shell call:

```bash
pnpm install && pnpm --filter @chessbook/web build # apps/web/dist: build again after a web change
RUN=$(mktemp -d)
node --import ./apps/server/node_modules/tsx/dist/esm/index.mjs smoke-tests/stubs/serve.ts >"$RUN/stub.log" 2>&1 &
echo $! >"$RUN/pids"
until grep -q CHESSCOM_API_URL= "$RUN/stub.log"; do sleep 0.2; done
PORT=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
(cd apps/server && exec env -u LICHESS_TOKEN -u LICHESS_USERNAME -u CHESSCOM_USERNAME -u STOCKFISH_PATH \
  $(grep _URL= "$RUN/stub.log") PORT=$PORT HOST=127.0.0.1 DATABASE_PATH="$RUN/chessbook.sqlite" \
  WEB_DIST_DIR="$PWD/../web/dist" node --import tsx src/main.ts >"$RUN/server.log" 2>&1) &
echo $! >>"$RUN/pids"
until curl -sf "http://127.0.0.1:$PORT/api/settings" >/dev/null; do sleep 0.2; done
echo "app on http://127.0.0.1:$PORT (pages and /api), pids and logs in $RUN"
# when done, with the path printed above: kill $(cat <RUN>/pids); rm -rf <RUN>
```

- Seed and reset through the API only, never by writing SQLite. A fresh database has the two default repertoires and
  `onboarded: false`: `PATCH /api/settings {"onboarded":true}`, `POST /api/repertoires {"name","side"}`,
  `POST /api/repertoires/:id/import {"pgn"}`, `DELETE /api/repertoires/:id` (`smoke-tests/helpers/api.ts` `reset()`).
  The stub knows one player, `hero` (any `hero-…` is a copy), and the study `https://lichess.org/study/e2eStudy`; a
  route it lacks answers 500.
- Suites: `pnpm test` is Vitest only (domain, server, web; ~5 s); `pnpm check` adds typecheck and eslint (~15 s);
  `pnpm smoke` is the Playwright browser suite (~10 s, builds the web app when stale), in neither of them;
  `scripts/run-tests.sh --all` runs all of it. Slow: `--coverage`, `--mutation`.
- One smoke spec: `pnpm smoke practice` (matches the file name) or `pnpm smoke -g "<test title>"`.
