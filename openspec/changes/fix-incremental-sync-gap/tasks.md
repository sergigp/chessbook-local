# Tasks

## 1. Sources fetch oldest first on incremental syncs

- [x] 1.1 Lichess: add `sort=dateAsc` when `since` is given; update the incremental request test in `lichess-game-source.test.ts` and verify it passes
- [x] 1.2 Chess.com: when `since` is given, read archives oldest first, stop at `max`, keep the oldest `max`; add a test in `chesscom-game-source.test.ts` that newer archives are not read and the oldest games are returned
- [x] 1.3 Fake game source returns the oldest `max` games after `since` (newest `max` without); add a synchronizer test syncing a 250-game gap twice and verify all 250 games are stored

## 2. Verification

- [x] 2.1 `pnpm check` is green and touched files are formatted with prettier
