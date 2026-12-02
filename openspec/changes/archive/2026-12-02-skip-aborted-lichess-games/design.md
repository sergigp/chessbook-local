# Design

## Context

`toImportedGame` in the Lichess game source filters on a `UNFINISHED` status set (`created`, `started`) and maps a
missing `winner` to `1/2-1/2`. Lichess counts `aborted` and `noStart` as finished statuses, and the user games export
(`finished=true` by default) can return them.

## Goals / Non-Goals

**Goals:** never store a Lichess game that was not actually played.

**Non-Goals:** cleaning up aborted games already stored by earlier syncs; changing the Chess.com mapping.

## Decisions

- Extend the skipped status set with `aborted` and `noStart` instead of deriving the result from the PGN `Result`
  tag: smallest change, keeps one source of truth (the JSON status/winner).
- Skip `noStart` regardless of `winner`: the game never started on the board, so it holds no opening information and
  should not count in performance stats. (Self-answered open question.)
- `unknownFinish` is left as is (out of the reported scope; rare, and may hold real moves).
- No data migration: removing previously stored aborted games would silently change user data; users can live with
  the few existing rows. (Self-answered open question; conservative choice.)

## Risks / Trade-offs

- [A `noStart` game with a winner was counted as a win/loss before] → It now disappears from new syncs; acceptable
  since no move was played.
