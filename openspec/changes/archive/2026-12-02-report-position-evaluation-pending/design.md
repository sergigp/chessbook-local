# Design

## Context

`loadSources` in the position reporter reads band, masters and the position evaluation from the cache and, on a miss,
waits for all three within the network budget. Explorer misses are then handed to `explorer.prefetch` and reflected
in `pending` via `explorer.isPending`. The evaluation miss is not: the evaluator keeps computing it (it is in flight
inside the evaluator), but the report does not say so. Candidate evaluations already use `evaluator.prefetch` +
`evaluator.isPending` → `evaluationPending`.

## Goals / Non-Goals

**Goals:** the client keeps polling while the position evaluation is still being computed.

**Non-Goals:** changing the network budget, the explorer `pending` semantics, or the builder UI beyond polling.

## Decisions

- **New `evaluationPending` field instead of folding into `pending`.** `pending` is documented as "explorer data not
  fetched yet" and drives the "Loading statistics…" hint; folding the eval into it would show that hint while
  statistics are already present. A separate flag mirrors the per-candidate `evaluationPending` and keeps `pending`'s
  contract. Alternative (reuse `pending`) rejected for that UI regression.
- **Required boolean on the schema.** The server always sets it; making it required keeps the type honest. It is an
  additive response field, so older clients ignore it.
- **Queue with `evaluator.prefetch([epd])` when the evaluation is missing**, then read `evaluator.isPending(epd)`.
  The real evaluator's prefetch skips positions already in flight, already queued, or recently unknown, so a slow
  in-flight fetch is not duplicated and an unknown position is not reported pending forever. This mirrors how missing
  explorer sources are handled.
- **Web:** `isStreaming` also returns true for `report.evaluationPending`; the 40-refetch cap still bounds polling.

## Risks / Trade-offs

- [Extra background evaluation for a position the cloud just reported unknown] → prefetch honours the evaluator's
  unknown TTL, so nothing is queued.
- [Web fixtures/tests constructing `PositionReport` need the new field] → update them in the same change.
