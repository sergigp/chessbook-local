# Proposal

## Why

`POST /api/positions/evaluation` only checks that `bestUci` looks like a UCI move. Any well-formed move, even one that
is illegal in the posted position or written in king-to-rook castling form, is cached and later served as the
position's best move.

## What Changes

- Reject a browser evaluation whose `bestUci` is not a legal move in the posted position: 400
  `{ "error": "Illegal move" }`, nothing stored.
- Store `bestUci` in standard UCI: king-to-rook castling (`e1h1`) is normalised to `e1g1` before caching.

## Capabilities

### New Capabilities

### Modified Capabilities
- `position-explorer`: Browser evaluation recording validates and normalises `bestUci`.

## Impact

- `apps/server/src/domain/services/evaluation-recorder.ts`, `apps/server/src/application/http/positions.test.ts`.
- `packages/domain/src/explorer/errors.ts`: additive `IllegalMove` tagged error.
- API: a request that used to be accepted (illegal `bestUci`) now answers 400. The web client posts moves from its own
  engine search, which are legal, so it is not affected.
