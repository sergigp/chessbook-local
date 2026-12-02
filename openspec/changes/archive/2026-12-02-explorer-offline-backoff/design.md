# Design

## Context

`createLichessExplorerClient` is cache-first with in-flight deduplication and a background queue, but a failed
download leaves no trace: the next `lichess`/`masters` lookup and the next `prefetch` hit the network again. The
position reporter calls both on every poll. The cloud evaluator solves the same problem with an in-memory
`unknownUntil` map (`UNKNOWN_EVALUATION_TTL_MS`, 30 min).

## Goals / Non-Goals

**Goals:**
- At most one failing request per explorer resource per minute while Lichess is unreachable.
- Reports stop being `pending` for sources that just failed, ending the builder's polling.

**Non-Goals:**
- A global "Lichess is down" circuit breaker across resources.
- Persisting failures across server restarts, or changing the evaluator.
- Any web change.

## Decisions

- **Per-resource in-memory map `unavailableUntil` in the explorer client**, keyed by the existing `cacheKey`, set when
  `download` yields no data and checked in `load` (direct lookups, non-cache-only) and in `prefetch`/`drain`. Mirrors
  the evaluator's `unknownUntil`, so the two clients behave alike. Alternative — a global breaker — would also stop
  unrelated resources after a single 404/500 and is more machinery than the bug needs.
- **TTL 1 minute (`EXPLORER_RETRY_AFTER_MS`)** rather than the evaluator's 30 min: explorer data is the core of the
  builder and Lichess outages / Wi-Fi drops are usually short; one minute covers the whole builder polling window
  (40 × 1.5 s = 60 s) so a position offline gets one attempt per source, and revisiting after a minute retries.
- **Every failure counts** (network error, non-ok status after the limiter's 429 retries). A masters PGN 404 is a
  known "unknown game" answer (`null`), not a failure, so it does not start the back-off.
- **Time via the injected `clock`**, so tests use `fixedClock` / a mutable clock without sleeping.
- `isPending` stays "queued or in flight"; since a recently failed resource is never queued, the reporter's
  `pending` turns false with no reporter change.

## Risks / Trade-offs

- [Lichess comes back within the minute] → data shows up on the next visit after the minute instead of immediately;
  acceptable, the user is already looking at an offline position.
- [Map grows with visited failing positions] → entries are tiny and bounded by positions visited during one server
  run; expired entries are deleted on access.
