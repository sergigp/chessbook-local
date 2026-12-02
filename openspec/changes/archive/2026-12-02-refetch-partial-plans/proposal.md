# Proposal

## Why

When following the masters main line takes longer than the 2.5 s network budget (cold cache, busy rate limiter), the
plans endpoint answers with plans derived only from the cached part of the line, and nothing marks the answer as
partial. The builder caches plans with an infinite stale time, so the first visit to an uncached position keeps a
truncated (often empty) plans list for the whole session, even after the background fetches complete.

## What Changes

- **BREAKING** (internal API, both ends in this repo): `GET /api/positions/plans` answers `{ plans, pending }` instead of
  a bare array. `pending` is `true` when the network budget was exceeded and the plans come from cached data only.
- The builder refetches plans while the answer is `pending` (same 1.5 s poll and cap as the position report) and keeps
  only a complete (non-pending) answer for the rest of the session.

## Capabilities

### New Capabilities

### Modified Capabilities

- `model-games-and-plans`: plans endpoint response carries `pending`; the network-budget scenario marks the answer
  pending; the web app keeps only complete answers and polls pending ones.

## Impact

- `apps/server/src/domain/services/plan-finder.ts`, `apps/server/src/application/http/positions.ts` (+ test)
- `apps/web/src/screens/builder/use-position-report.ts` (`usePlans`), (selects `plans`, so `builder-view.tsx` is unchanged)
