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
