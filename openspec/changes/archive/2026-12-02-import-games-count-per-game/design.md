# Design

## Context

`tallyMoves` flattens the first 20 plies of every game and increments a counter per `(epdBefore, uci)` occurrence.

## Goals / Non-Goals

**Goals:** `minGames` counts distinct games.

**Non-Goals:** changing the 20-ply window, tie-breaking or the walk.

## Decisions

- **De-duplicate per game inside `tallyMoves`**: keep a per-game set of `epd|uci` keys and skip repeats before
  incrementing. Alternative: dedupe the plies before calling `tallyMoves` in the importer — rejected, the tally's own
  doc says it counts games, so the invariant belongs there.
- The representative `PlayedMove` stays the last one seen (same as today); all occurrences of the same key share epd,
  uci and SAN, so which one is kept does not matter.

## Risks / Trade-offs

- [Imports from repetitive games add fewer moves] → intended; this is what `minGames` promises.
