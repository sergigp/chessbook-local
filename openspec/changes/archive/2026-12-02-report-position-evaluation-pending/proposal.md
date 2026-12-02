# Proposal

## Why

The position report's `pending` flag only tracks the band and masters explorer sources. When the explorer data is
cached but the position's own evaluation (cloud eval or local engine) is slower than the network budget, the report
comes back with no `evaluation` and nothing pending, so the builder stops polling and the evaluation only shows up
after some unrelated refetch.

## What Changes

- The position report gains a boolean `evaluationPending`: true when the report has no evaluation of the reached
  position and one is queued or in flight in the background.
- A missing position evaluation is queued for a background evaluation (deduplicated with an in-flight one), like the
  missing explorer sources already are.
- The web app keeps polling a report while `evaluationPending` is true (same interval and 40-refetch cap).
- `pending` keeps its meaning (explorer data still loading), so the "Loading statistics…" hint is unaffected.

## Capabilities

### New Capabilities

### Modified Capabilities

- `position-explorer`: the report response gains `evaluationPending`; a missing position evaluation is queued in the
  background; the web app polls while it is pending.

## Impact

- `packages/domain/src/explorer/position-report.ts` (additive field on the shared schema).
- `apps/server/src/domain/services/position-reporter.ts`, positions route tests.
- `apps/web/src/screens/builder/use-position-report.ts` (`isStreaming`) and web fixtures that build a report.
