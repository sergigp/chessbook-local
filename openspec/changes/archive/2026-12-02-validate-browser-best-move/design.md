# Design

## Context

`EvaluationRecorder.record` normalises the EPD (`toEpd`) and saves; `bestUci` passes through untouched. The HTTP route
maps any recorder error to 400 with its message. `toStandardUci(epd, uci)` in `chess/position.ts` already plays a move
and returns its standard UCI, or `undefined` when illegal.

## Goals / Non-Goals

**Goals:** never cache an illegal best move; cache castling in standard UCI.

**Non-Goals:** validating `cp`/`mate`/`depth` against the position; cloud/local evaluation paths (they come from
trusted engines).

## Decisions

- **Reject instead of silently dropping `bestUci`.** Dropping would store an evaluation that may itself be bogus (the
  client sent nonsense) and hides the error; rejecting mirrors the existing "Illegal position" behaviour. The web client
  ignores failures, so no UI change.
- **Validate before the depth comparison.** An illegal request is rejected even when a deeper evaluation is cached, so
  the answer does not depend on cache state.
- **Check in the recorder (domain service), not in the Zod schema.** Legality needs the position; the route keeps
  shape validation only. New `IllegalMove` tagged error added to `packages/domain/src/explorer/errors.ts` (additive),
  the route already answers any recorder error with 400 and its message.

## Risks / Trade-offs

- [A client relying on posting illegal moves gets 400] → none exists; the bundled web client posts engine moves.
