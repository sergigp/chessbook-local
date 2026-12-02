# Proposal

## Why

The repertoire settings screen decides "Use my global setting" by comparing the effective threshold with the global one
rounded to "1 in N". A repertoire with its own explicit threshold equal to the global one (e.g. both 1/150) is shown as
following the global setting, yet changing the global setting later does not move it.

## What Changes

- `GET /api/repertoires/:id/overview` additionally returns `ownThreshold`, present only when the repertoire has its own
  coverage threshold.
- The settings coverage depth picker selects "Use my global setting" only when `ownThreshold` is absent; otherwise it
  selects the preset (or custom value) of the own threshold.

## Capabilities

### New Capabilities

### Modified Capabilities
- `repertoire-management`: overview endpoint returns `ownThreshold`; settings screen shows the global option selected
  only for repertoires without their own threshold.

## Impact

- `packages/domain/src/repertoire/repertoire-overview.ts` (additive optional field).
- `apps/server/src/domain/services/repertoire-overviewer.ts`.
- `apps/web/src/screens/repertoire/repertoire-settings-panel.tsx`.
