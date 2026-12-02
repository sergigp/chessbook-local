# Proposal

## Why

Changing a Lichess or Chess.com username breaks games: the sync cursor is the latest stored game of the *source*, so
the new account's games older than the old account's latest game are never fetched, and the old account's games stay
stored and keep feeding the review, performance and import-from-games results.

## What Changes

- The incremental sync cursor of a source becomes the latest stored game of that source played by the currently
  configured username of the source (case-insensitive). A new username with no stored games syncs like a first sync.
- Review (re-review on sync and the review list), performance and import-from-games only use stored games played by
  the currently configured username of their source. Games of a source with no configured username are ignored.
- Games of a previous username are kept in storage (not deleted); they count again if that username is configured
  again.

## Capabilities

### New Capabilities

### Modified Capabilities
- `game-sync`: incremental sync cursor is per configured username, not per source.
- `game-review`: review, review list, performance and import-from-games consider only games of the configured
  usernames.

## Impact

- `apps/server/src/domain/services/game-synchronizer.ts`, `game-reviewer.ts`, `game-performance-reporter.ts`,
  `game-repertoire-importer.ts`; `domain/games/game.ts` (helper); `sqlite-game-repository.ts` (`findLatest` takes the
  username); `main.ts` wiring (settings repository passed to performance reporter and importer).
- No API shape change, no migration.
