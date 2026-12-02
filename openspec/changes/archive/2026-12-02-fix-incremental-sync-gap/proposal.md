# Proposal

## Why

When more than 200 games were played since the latest stored game of a source, an incremental sync keeps only the 200
newest, and the next sync starts after the newest stored game. The older games in that gap are never fetched, so they
are lost for good (both Lichess and Chess.com).

## What Changes

- On an incremental sync (a game of the source is already stored), each source returns the **oldest** games played
  after the latest stored one, up to the 200 per-sync cap, instead of the newest. Repeated syncs then catch up through
  the gap without skipping games.
- Lichess: incremental exports ask for games in ascending date order.
- Chess.com: incremental syncs read monthly archives oldest first and keep the oldest games up to the cap.
- First syncs (nothing stored) are unchanged: the most recent games, newest first.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `game-sync`: the per-sync cap, incremental sync, Lichess export and Chess.com archive requirements change from
  "newest games first" to "oldest games after the latest stored one" on incremental syncs.

## Impact

- `apps/server/src/infrastructure/client/lichess-game-source.ts`, `chesscom-game-source.ts` (+ tests).
- `apps/server/src/infrastructure/testing/fake-game-source.ts` and `game-synchronizer` tests (regression test).
- No API shape, schema or UI change. A large backlog now takes several syncs to catch up, oldest games first.
