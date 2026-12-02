# Design

## Context

The overview exposes only the effective threshold; the settings panel guesses "follows global" by rounding.
`Repertoire.coverageThreshold` already holds the own threshold (optional).

## Goals / Non-Goals

**Goals:** the picker reflects whether the repertoire stores its own threshold.

**Non-Goals:** changing how the effective threshold is computed, or the picker's preset/custom rendering.

## Decisions

- **Add `ownThreshold` to the overview** rather than having the settings screen fetch the bare repertoire: the screen
  already renders from the overview, and the field is additive (older clients ignore it). Name `ownThreshold` (not
  `coverageThreshold`) so it is not confused with the effective `threshold` next to it.
- **Picker value = `ownThreshold`** (undefined → global). No rounding comparison any more.

## Risks / Trade-offs

- [A repertoire saved with an own threshold equal to global through the old UI now shows the preset instead of
  "global"] → correct by definition: it does not follow the global setting; the user can pick "Use my global setting".
