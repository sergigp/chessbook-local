# Proposal

## Why

The Lichess game source only treats `created` and `started` as unfinished, so games that Lichess ends without being
played (`aborted`, `noStart`) reach the sync with no winner and are stored as draws. They then show up as draws in
the performance stats and in repertoire imports from games.

## What Changes

- Lichess games whose status is `aborted` or `noStart` are skipped by the Lichess game mapping, like `created` and
  `started` games.

## Capabilities

### New Capabilities

### Modified Capabilities
- `game-sync`: the "Lichess game mapping" requirement also skips `aborted` and `noStart` games.

## Impact

- `apps/server/src/infrastructure/client/lichess-game-source.ts` and its test.
- Games already stored before the fix are not touched (no migration).
