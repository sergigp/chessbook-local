# Proposal

## Why

The import screen enables "Import study" for any text that merely contains `lichess.org/study/` plus 8 alphanumerics,
while the server only accepts an anchored URL. URLs such as `https://lichess.org/study/AbCd1234/XyZ98765/extra`,
`https://lichess.org/study/AbCd12345` or `https://evil.org/lichess.org/study/AbCd1234` enable the button and then fail
with a 400.

## What Changes

- The web app enables "Import study" only when the trimmed URL matches the same rule the server validates
  (`http(s)://[www.]lichess.org/study/<8 alphanumeric id>[/<8 alphanumeric chapter id>]`, optional trailing slash,
  query or fragment).
- The URL pattern moves to `packages/domain` so server and web share one definition (server behaviour unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `pgn-import-export`: "Study form" — the enable rule becomes "a URL the server accepts as a Lichess study URL".

## Impact

- New `packages/domain/src/repertoire/lichess-study-url.ts` (+ test) — additive shared-contract change.
- `apps/server/src/domain/pgn/lichess-study.ts` imports the shared pattern (no behaviour change).
- `apps/web/src/screens/import/import-screen.tsx` (`StudyForm`).
- No API shape, schema or migration change.
