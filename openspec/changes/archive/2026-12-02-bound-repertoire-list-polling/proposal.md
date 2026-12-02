# Proposal

## Why

The home repertoire list re-fetches `GET /api/repertoires` every 4 s for as long as any summary has no `coverage`. Summaries carry no `updating` flag, so when explorer data can never arrive (offline, rate limited, position unavailable on Lichess) coverage stays unknown and the home screen polls forever.

## What Changes

- The web repertoire list stops polling once the list has not changed for 2 minutes while coverage is still unknown.
- Polling starts again when the list changes (e.g. a move is saved, coverage of another repertoire arrives) or when the screen is opened again.
- No API change.

## Capabilities

### New Capabilities

### Modified Capabilities

- `repertoire-management`: "Repertoire list in the web app" bounds the 4 s polling while coverage is unknown.

## Impact

- `apps/web/src/repertoire/use-repertoire-queries.ts` (`useRepertoires`) and its unit test.
- No server, API or database change.
