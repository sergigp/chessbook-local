# Proposal

## Why

The user wants to set their Chess.com username in Settings and reach their games from a "My games" item in the top
bar. Settings › Online accounts already stores the Chess.com username, and `/games` already syncs and reviews games.
The only gap is the label: the top bar says "Games", not "My games".

## What Changes

- The top bar's main navigation link "Games" is renamed "My games". It still opens `/games`.
- The games screen's breadcrumb "Home › Games" becomes "Home › My games", matching the link.
- Nothing else changes: the Chess.com username setting, the `/games` route, its tabs and the API stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-shell`: the Top bar requirement names its navigation links Practice, My games and Settings.

## Impact

- `apps/web/src/components/app-layout.tsx`: nav link label.
- `apps/web/src/screens/games-screen.tsx`: breadcrumb label.
- `apps/web/src/app.test.tsx`, `smoke-tests/specs/games.spec.ts`: they click the link by its name.
- No API, storage or dependency change.

## Evidence

A screenshot of the top bar with "My games" active on `/games`, breadcrumb "Home › My games" visible.
