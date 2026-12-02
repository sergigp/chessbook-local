# Test plan

Goal: change anything without fear. One command runs everything; gaps are closed where bugs hide (web screens,
wiring, real browser flows); coverage can only go up.

## Where we are (2026-12-02)

- 69 test files, 462 tests, all green, ~10 s. Only `pnpm check` exists (typecheck + lint + vitest).
- Line coverage: server ~97%, shared domain ~95%, web **screens 22%**, web board/repertoire ~64%.
- `server/main.ts` (wiring) untested. `pnpm smoke` points at `smoke-tests/`, which doesn't exist: no browser tests.
- CI runs `pnpm check` only on push to main (release), not on PRs.
- Web screen tests each hand-roll a fake `fetch` (6 copies), so screens are expensive to test → few are.

## Work packages

### WP0 Runner + coverage (do first, small)
- `scripts/run-tests.sh`, modelled on yarrtube's: suite flags `--lint` (typecheck + eslint), `--unit` (domain +
  server), `--web`, `--e2e`, `--all`, `--ci`, plus `--coverage`. Output to logs; terminal shows progress, counts,
  only failing tests; installs deps/browsers when missing so a fresh worktree just works.
- Add `@vitest/coverage-v8`; thresholds set at today's numbers (ratchet: raise as WPs land, never lower).
- CI workflow on pull requests running `--ci`.

### WP1 Web test harness (do first, unblocks WP2)
- `renderScreen(<Screen/>, { route, path })`: QueryClient + router + toast providers in one call.
- `inProcessApi()`: `fetch` served by the **real server app** (`createApp` + `testDatabase()` + existing fakes from
  `server/infrastructure/testing/`), so screen tests exercise real server logic, not hand-written JSON.
  Plus seed helpers (create repertoire, add moves) going through the API.
- `failingApi(path, status)` for error-state tests. Migrate the 6 hand-rolled fakes.

### WP2 Web screens (parallel, 3 agents after WP1)
Behaviour tests per screen (what the user sees/clicks), happy path + load error + empty state + key edge cases:
- 2a Builder: builder-screen/view, candidate list, replies, saved-move card, replace dialog, use-position-report.
- 2b Practice: practice screen/session view, use-practice-session (answer right/wrong, hint, resume, finish).
- 2c Rest: home, import, games, settings, repertoire settings/overview, model-games panel, rating-fields.

### WP3 Server gaps (parallel)
- `main.ts`: extract a `buildApp(env)` so wiring is testable; boot test hits each router once.
- Migrations: DB built at each old schema version upgrades cleanly with data kept.
- Uncovered branches: `rating-band`, http routers' error paths, repertoire-move repository.
- Property tests (fast-check) where invariants exist: SRS scheduling, repertoire tree/graph, PGN export↔import
  round-trip.

### WP4 Browser end-to-end (after WP0)
- Playwright suite in `smoke-tests/`: starts the real server + built web on free ports with a temp DB.
- External services (Lichess explorer/cloud eval/studies, chess.com) replaced by a local stub server; needs
  additive URL env overrides in `main.ts` (like yarrtube's `YARRTUBE_YOUTUBE_API_URL`). No network.
- ~6 golden flows: onboarding → create repertoire → add moves in builder → practice a line → import PGN → sync games.

### WP5 Mutation testing + test-quality audit (after WP0, it owns package.json then)
- StrykerJS with the vitest runner (`@stryker-mutator/core` + `@stryker-mutator/vitest-runner`), incremental mode
  (`reports/stryker-incremental.json` cached) so reruns only mutate changed code.
- Scope: `packages/domain` + `apps/server/src/domain` (pure logic, fast, where bugs cost most); web/infra later
  only if cheap. Run via `scripts/run-tests.sh --mutation` (not in `--ci` by default: too slow; maybe a weekly or
  manual CI job). Break threshold set at today's score (ratchet).
- Audit: read the existing tests + surviving mutants, then strengthen weak tests (missing assertions, asserting only
  "no throw", over-mocked, untested branches). Report the score before → after.

## Rules for every agent
- Follow CLAUDE.md + typescript-architect skill (`it('should …')`, real SQLite, hand-written fakes, no `vi.mock`).
- Test behaviour, not implementation; no snapshot tests.
- Found a bug → failing test first, then fix, in its own `fix(...)` commit; list it in the report.
- `scripts/run-tests.sh --all` green before every commit.

## Order (all in this one worktree; agents don't commit, the orchestrator commits each WP)
1. Phase 1, parallel: WP0 runner/CI/coverage · WP1 web harness · WP3-main (`main.ts` → testable `buildApp(env)` +
   base-URL env overrides for every external service + boot test).
2. Phase 2, parallel: WP2a · WP2b · WP2c · WP3 rest · WP4 browser tests · WP5 mutation setup + server audit.
3. Phase 3: mutation pass over what phase 2 wrote (web logic files too if fast enough); raise coverage + mutation
   thresholds to the new numbers.

Same-tree rules: touch only the files your WP owns; never install/remove deps unless your WP owns `package.json`;
while others work, verify with your own tests (`pnpm vitest run <paths>`) and `pnpm typecheck`; don't fix other
agents' in-progress breakage, report it.
