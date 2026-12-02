# Design

## Context

`useRepertoires` uses TanStack Query `refetchInterval` returning 4000 while any summary lacks `coverage`. The server cannot tell "not fetched yet" from "fetch failed" on cache-only lookups, so the summary has no reliable `updating` signal (see proposal.md - Why).

## Goals / Non-Goals

**Goals:** bound polling on the home screen without an API change.

**Non-Goals:** adding an `updating` flag to summaries; the overview screen's `updating` polling (it shares the root cause and is left for a separate change); retrying failed explorer fetches.

## Decisions

- **Stall window on the client, not a server flag.** A pure helper decides the next delay from the summaries, the time the list last changed and now: no unknown coverage → `false`; unknown and unchanged for ≥ 2 min → `false`; otherwise 4000 ms. Alternative (server `updating` on summaries) would need the explorer client to report failed lookups and an API/schema change, larger than the bug.
- **"Changed" = structural difference of the fetched list** (JSON of the summaries). Saving moves invalidates the query; the new list differs (saved count), so the window restarts. A per-hook ref holds the last list and its change time, so remounting the screen starts a fresh window.
- **2 minutes**: 30 polls; explorer prefetch with backoff (1 min after a Lichess failure) gets at least one retry inside the window.

## Risks / Trade-offs

- [Coverage arrives after polling stopped] → shown on the next refetch (window focus, navigation, mutation invalidation).
