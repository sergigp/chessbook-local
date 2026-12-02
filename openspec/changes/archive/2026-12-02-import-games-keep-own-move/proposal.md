# Proposal

## Why

Importing a repertoire from games adds my most played move at every one of my turns, even when the repertoire
already has a different own move there. A repertoire with `1.e4 e5 2.Nf3` and games that mostly went `2.Bc4` gets
`Bc4` as a second own move (plus its replies), silently turning an import into a rewrite of choices the user made.

## What Changes

- At my turn in a position where the repertoire already holds an own move (enabled or disabled), the import adds no
  new own move; it walks on only through the stored own moves that were played at least `minGames` times.
- Positions without a stored own move keep today's behaviour (my single most played move).
- Opponent replies are unchanged.

## Capabilities

### New Capabilities

### Modified Capabilities
- `game-review`: requirement "Imported moves" now keeps the user's existing own move choice.

## Impact

- `apps/server/src/domain/games/repertoire-from-games.ts`, `apps/server/src/domain/services/game-repertoire-importer.ts`.
- `POST /api/games/import-repertoire` may report fewer `added` moves; no API shape change.
