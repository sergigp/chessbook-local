# Proposal

## Why

An unexpected server failure answers 500 with the raw internal error message, so the UI shows texts such as
`UNIQUE constraint failed: repertoire_move.repertoire_id, ...` (e.g. on concurrent imports) or Lichess status details.
These messages leak internals and mean nothing to the user.

## What Changes

- An unexpected failure (anything not handled as an HTTP error or a domain error) answers 500 with the fixed body
  `{ "error": "Internal server error" }`; the full error is still logged on the server.
- Handled errors (404, 422, 400 and any deliberate HTTP error) keep their messages unchanged.
- A Lichess study export failing with an unexpected status now answers 500 with the generic message; the web app
  already shows its own study-specific text for any 5xx study import, so the user-visible text there is unchanged.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `platform`: "Error envelope" — unexpected failures no longer expose their message.
- `pgn-import-export`: "Study errors" — the Lichess failure scenario answers with the generic 500 body.

## Impact

- `apps/server/src/application/http/app.ts` (`onError`), its tests and any test asserting a raw 500 message.
- Web: a non-study import failing with 500 shows "Internal server error" instead of the internal text.
