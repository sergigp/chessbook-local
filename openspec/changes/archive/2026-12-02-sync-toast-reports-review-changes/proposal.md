# Proposal

## Why

Every sync re-reviews all stored games, so editing a repertoire and syncing can surface new mistakes or gaps without
any new game. The sync toast drops the counts whenever no game was added and just says "No new games", hiding
exactly the information the re-review produced.

## What Changes

- When no game was added but the sync found new mistakes or gaps, the toast reads
  "No new games: <m> mistake(s), <g> gap(s)".
- "No new games" alone stays when nothing changed; the message with new games is unchanged.

## Capabilities

### New Capabilities

### Modified Capabilities
- `game-sync`: requirement "Sync from the games screen" — toast wording when no games were added.

## Impact

- `apps/web/src/screens/games/games-screen.tsx` (sync toast message, moved to a small tested helper). No API change.
