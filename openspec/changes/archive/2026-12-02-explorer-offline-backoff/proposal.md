# Proposal

## Why

While Lichess is unreachable, every position report retries each missing explorer source (a fetch within the network
budget, then a re-queued background fetch) and answers `pending: true`. The builder polls a pending report every
1.5 s up to 40 times, so offline each position causes up to ~80 failing requests per source through the shared rate
limiter, delaying every other Lichess request. The evaluator already avoids this with a 30-minute "unknown" TTL; the
explorer has no equivalent.

## What Changes

- The explorer client remembers a failed fetch (network error or non-success status) per resource for 1 minute and
  skips the network for that resource meanwhile, both for direct lookups and background prefetches.
- A report whose missing sources all failed recently is answered with `pending: false`, so the builder stops polling
  instead of hammering an unreachable Lichess.
- After the minute, the next lookup of that resource tries the network again.

## Capabilities

### New Capabilities

### Modified Capabilities
- `position-explorer`: "Pending explorer data" no longer queues or reports pending for a source that failed in the
  last minute; "Explorer failure handling" gains the 1-minute back-off.

## Impact

- `apps/server/src/infrastructure/repositories/lichess-explorer-client.ts` (+ its test).
- `GET /api/repertoires/:id/position` (report) answers `pending: false` sooner while offline; no schema change.
- No web change: the builder already stops polling when the report is not pending.
