# Design

## Context

`PlanFinder.find` races `followMainLine` against the network budget and, on timeout, re-walks the line cache-only. The
route returns the plan array as is. `usePlans` uses `staleTime: Infinity`. The position report already solves the same
problem with a `pending` flag polled by the web app (`PENDING_POLL_MS`, `MAX_PENDING_POLLS`).

## Goals / Non-Goals

**Goals:** mark budget-truncated plans as pending; make the builder replace them once the data is in.

**Non-Goals:** changing plan derivation, the budget, or explorer fetching/deduplication.

## Decisions

- **Response shape `{ plans, pending }`** rather than a response header or a short `staleTime`. Mirrors
  `/positions/evaluation` and the report's `pending`, stays typed through the Hono client. A short stale time alone
  would refetch complete answers needlessly and still could not tell partial from complete. No `packages/domain`
  schema change: the response type is inferred from the route.
- **`pending` = budget exceeded.** The finder returns `pending: true` whenever it fell back to the cache-only walk,
  even if the cached walk happens to be complete; the next request (now fast, from cache) answers `pending: false`.
  Simpler and conservative: at worst one extra request.
- **Web polling** reuses `PENDING_POLL_MS` and `MAX_PENDING_POLLS` via `refetchInterval` on `usePlans`; keeps
  `staleTime: Infinity`, so complete answers are still fetched once per position. Partial plans are shown while
  polling (no loading state), matching the report.

## Risks / Trade-offs

- [Lichess never returns the data (rate-limited for long)] → polling stops after 40 refetches; the partial answer then
  stays cached as before. Accepted; same cap as the report.
