# Tasks

## 1. Sync cursor per username

- [x] 1.1 Make `GameRepository.findLatest` take the username and match it case-insensitively on white/black; update fakes/callers; verify with a games HTTP test where a username change syncs without a `since` bound
- [x] 1.2 Use the configured username in `game-synchronizer.ts` and verify `pnpm check` passes

## 2. Only my games count

- [x] 2.1 Add `isMyGame(game, settings)` to `domain/games/game.ts`
- [x] 2.2 Filter games with it in the reviewer (`reviewAll`, `list`), performance reporter and importer; wire settings in `main.ts`; verify with a games HTTP test that a previous username's mistake game is not listed nor used by performance/import after the change
- [x] 2.3 Run `pnpm check` and prettier on touched files

## Workflow follow-up

- Sync specs, archive the change and open the PR with `/openspec:finish`.
