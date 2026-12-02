# Design

## Context

`syncSource` asks each source for games after the latest stored game (`since`) with `max: 200`. Both sources return
the newest games: Lichess exports newest first by default, Chess.com reads archives newest first and cuts the sorted
list to the newest `max`. The next sync's `since` is the newest stored game, which skips the older part of the gap.

## Goals / Non-Goals

**Goals:** never skip games between syncs; keep the 200 per-source cap and the one-request Lichess sync.

**Non-Goals:** fetching an unbounded backlog in one sync; changing first-sync behaviour; changing the
`GameSource` interface or the sync report.

## Decisions

- **Oldest-first on incremental syncs, in the sources.** When `since` is given, Lichess adds `sort=dateAsc`; Chess.com
  reads archives oldest first, stops once `max` games are collected, sorts ascending and keeps the first `max`. The
  synchronizer is unchanged: the newest stored game after a capped sync is the last one fetched, so the next sync
  continues exactly there.
  - Alternative: page through the whole gap in one sync (loop until fewer than `max` come back). Rejected: removes the
    per-sync cap (one sync could hit Lichess/Chess.com for thousands of games) and changes the spec more.
  - Alternative: make the order an explicit `GameSource` option. Rejected as unnecessary: "since given" already means
    incremental, and the source contract stays the same.
- **First sync unchanged.** Without `since` there is no gap to lose; users still get their most recent games.
- **Return order.** Chess.com returns incremental results oldest first; order is irrelevant to the synchronizer
  (games are listed by played time from the repository).
- **Fake source mirrors real sources** (oldest `max` when `since` is given) so the synchronizer regression test
  covers two consecutive syncs over a 250-game gap.

## Risks / Trade-offs

- [A large backlog shows the oldest games first and needs several syncs] → Acceptable; each sync reports `added`, and
  the backlog only happens after 200+ games between syncs.
- [Lichess `since` filters by game creation time while we key on last-move time] → Pre-existing; the strict
  `playedAt > since` filter still prevents duplicates, and dedup by id covers the rest.
- [Two games with the identical played time straddling the cap] → The second would be filtered by the strict `>` on
  the next sync. Pre-existing edge case (millisecond/second timestamps of one player's games); not addressed.
