# Design

## Context

`ModelGameFinder` calls the explorer client directly. The client queues through the shared rate limiter (one request
in flight, 300 ms spacing, 60 s pause on 429 retried up to 3 times, 20 s per-request timeout) and returns `undefined`
both for "Lichess answered 404" and for any failure. Plans and the position report already bound their wait with
`withinBudget(promise, NETWORK_BUDGET_MS)` (`domain/shared/time-budget.ts`), which leaves the fetch running.

## Goals / Non-Goals

**Goals:**

- Bound both model game endpoints by `NETWORK_BUDGET_MS`.
- Tell "unknown game" (404) apart from "unavailable" (503) on the game endpoint.

**Non-Goals:**

- Changing the list endpoint's response shape (no `pending` flag); past the budget it keeps the existing "unavailable →
  empty list" contract.
- Changing the rate limiter, retries or web UI.

## Decisions

- **Budget value**: reuse `NETWORK_BUDGET_MS` (2.5 s) for both endpoints, injectable through
  `ModelGameFinderDeps.networkBudgetMs` like `PlanFinderDeps`. Alternative: a longer budget for the user-initiated
  game detail; rejected for consistency. Since the fetch continues and is cached, the web client's single automatic
  retry (`retry: 1`) usually succeeds.
- **List past budget**: answer from `masters(epd, { cacheOnly: true })` like plans do, i.e. an empty list when not
  cached. Alternative: 503 for the list; rejected to keep the existing spec'd "unavailable → empty" behaviour and the
  change minimal.
- **Unknown vs unavailable**: `ExplorerClient.masterGamePgn` returns `string | null | undefined`: `null` when Lichess
  answered 404, `undefined` when unavailable (offline, error status, cache-only miss). Alternative: a tagged union;
  rejected as heavier for a single call site. The 404 is not cached (unchanged).
- **Error**: new `ModelGameUnavailable` tagged error in `@chessbook/domain/explorer/errors` (additive); the router maps
  `ModelGameNotFound` → 404, `ModelGameUnavailable` → 503 with an exhaustive switch.
- **Fakes**: `fakeExplorerClient` returns `null` for unseeded PGNs (unknown game, as before) and accepts
  `unavailableMasterGames` ids that return `undefined`. The budget test uses a hand-written explorer whose PGN fetch
  never resolves, with a tiny budget.

## Risks / Trade-offs

- [A slow but working Lichess (queue behind prefetches) now yields 503 for the game after 2.5 s] → the fetch keeps
  running and is cached; the web retries once and the user can reopen the game.
- [Past the budget, the list still says "No master games here"] → same as offline today; the next request is served
  from the cache once the background fetch completes.
