## Why

Before a gap autofill the web dialog POSTs the line to the gap to `/moves`, so the opponent reply leading to the gap (e.g. 1…c5) is stored as a `manual` move. "Remove autofilled moves" and "Trim" never remove manual moves, so the reply stays forever; the POST response is also ignored, so a failed save is silent and autofill runs anyway. The server's autofill already saves the moves leading to the gap with source `autofill`, so the client save is redundant.

## What Changes

- The web autofill dialog no longer saves the line to the gap before calling autofill; it only calls `POST /autofill` with `gapEpd`, and the server saves the moves leading to the gap as `autofill`.
- The dialog's `gapLine` prop is removed.

## Capabilities

### New Capabilities

### Modified Capabilities

- `repertoire-builder`: the "Autofill run" requirement no longer saves the line to the gap from the web app first.

## Impact

- `apps/web/src/repertoire/autofill-dialog.tsx`, `apps/web/src/screens/builder/builder-view.tsx`.
- No API or server change.
