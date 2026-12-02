# Tasks

## 1. Lichess source

- [x] 1.1 Add failing tests in `lichess-game-source.test.ts`: lookback `since` with `sort=dateAsc`; a game created before the cursor and finished after it is returned; stored games are paged past and do not fill the cap; verify they fail on PR #4's code
- [x] 1.2 Add the optional `isStored` option to the game-source port and pass it from the synchronizer; verify typecheck
- [x] 1.3 Implement lookback, skip of stored games and paging in `lichess-game-source.ts`; verify the tests pass

## 2. Sync

- [x] 2.1 Add a sync test in `games.test.ts` with the real Lichess source over a fake export: 250 stored games in the window, a late-finishing game and a new game; verify the first sync adds 2 and the second adds 0, and that it fails on PR #4's code
- [x] 2.2 Run `pnpm check` and `npx prettier --write` on touched files; verify green

## Workflow follow-up

- Sync specs, archive the change and update PR #5 (`/openspec:finish`); note in the PR that PR #4 must merge first.
