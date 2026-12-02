# Proposal

## Why

Lichess's games export filters `since` by game **creation** time, but the incremental cursor is the latest stored
game's played time (its **last move** time). A game created before the latest stored game ended but finished after it
(correspondence games, or two overlapping games) is never returned by Lichess, so it is never imported.

This change builds on `fix-incremental-sync-gap` (PR #4), which makes incremental syncs take the **oldest** 200 games
after the cursor so a backlog larger than the cap is caught up over several syncs. The fix must keep that property.

## What Changes

- Incremental Lichess syncs ask for games created from 30 days before the cursor, oldest first (`sort=dateAsc`).
- Lichess games already stored are skipped instead of games played before the cursor, so a game created before the
  cursor but finished after it is imported.
- When a page of the export is full, the Lichess source asks for the next page (from the last creation time) until
  it has collected `max` games that are not stored or Lichess has no more games. Stored games in the lookback window
  therefore never fill the cap, and the sync cannot get stuck.
- The game-source port gets an optional "is this game stored" check that the synchronizer provides.

## Capabilities

### New Capabilities

### Modified Capabilities

- `game-sync`: "Incremental sync" (Lichess lookback and skip stored games), "Lichess game export" (lookback `since`,
  paging), "Game sources are not rate limited" (Lichess can make several sequential export requests).

## Impact

- `apps/server/src/infrastructure/client/lichess-game-source.ts`, `game-source.ts` (additive optional option),
  `domain/services/game-synchronizer.ts`, tests.
- Each incremental Lichess sync also downloads the games of the last 30 days before the cursor, so it is slower for
  very active players. No API, UI or schema change. Chess.com unaffected.
- Depends on PR #4 (`fix-bug-games-01`), which must merge first.
