# Proposal

## Why

The import-from-games tally counts a position+move once per occurrence, so a move repeated inside one game's first
20 plies (e.g. a knight shuffle) counts several times towards `minGames`: one game can import a whole line that the
"minimum 3 games" setting should have rejected.

## What Changes

- Each move is counted at most once per game from each position when building the tally; `minGames` becomes a true
  number of distinct games.

## Capabilities

### New Capabilities

### Modified Capabilities
- `game-review`: requirement "Repertoire built from most played moves" counts games, not occurrences.

## Impact

- `apps/server/src/domain/games/repertoire-from-games.ts` (`tallyMoves`).
- `POST /api/games/import-repertoire` may add fewer moves when games repeat positions; no API shape change.
