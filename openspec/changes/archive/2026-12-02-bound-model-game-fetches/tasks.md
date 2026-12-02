# Tasks

## 1. Explorer client

- [x] 1.1 Make `ExplorerClient.masterGamePgn` return `null` when Lichess answers 404 and `undefined` when unavailable; update `lichess-explorer-client.test.ts` (404 → null, 500 → undefined) and verify it passes
- [x] 1.2 Update `fakeExplorerClient`: unseeded PGN → `null`, `unavailableMasterGames` → `undefined`; verify typecheck

## 2. Model game finder and router

- [x] 2.1 Add `ModelGameUnavailable` to `packages/domain/src/explorer/errors.ts`
- [x] 2.2 `createModelGameFinder({ explorer, networkBudgetMs? })`: bound `list` and `find` with `withinBudget`, list falls back to cache-only, find maps `null` → NotFound and `undefined`/timeout → Unavailable; wire in `main.ts`
- [x] 2.3 Router: 404 for `ModelGameNotFound`, 503 for `ModelGameUnavailable`; add tests in `positions.test.ts` for unavailable game (503), game fetch past budget (503) and list past budget (200 empty); verify `pnpm check` is green

## Workflow follow-up

- Sync specs, archive the change and open the PR with `/openspec:finish`.
