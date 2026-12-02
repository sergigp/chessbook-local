# Design

## Context

`syncMessage` is a private function in `games-screen.tsx`; it appends the counts only when `report.added > 0`.

## Goals / Non-Goals

**Goals:** show review counts whenever they are non-zero. **Non-Goals:** server-side report changes, toast tone.

## Decisions

- **Show counts when `added > 0` or `mistakes + gaps > 0`.** Keeps "No new games" terse for the common no-op sync
  (alternative: always show "0 mistakes, 0 gaps" — noisier, rejected).
- **Move `syncMessage` to `apps/web/src/screens/games/sync-message.ts`** with a unit test, following the
  `game-review-rows.ts` pattern of pure helpers next to the screen. Rendering the screen just to read a toast string
  would need a full router/query/toast harness.

## Risks / Trade-offs

- None beyond wording; the counts are already in the report.
