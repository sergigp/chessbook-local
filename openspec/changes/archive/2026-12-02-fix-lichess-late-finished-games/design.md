# Design

## Context

After PR #4, an incremental sync passes `since = latest stored playedAt` and Lichess returns up to 200 games created
at or after it, oldest first (`sort=dateAsc`); the source keeps games with `playedAt > since`. Lichess `playedAt` is
`lastMoveAt`, but the export filters on `createdAt`. Games are deduplicated by id in the synchronizer.

## Goals / Non-Goals

**Goals:**

- A game that finished after the cursor is imported even if it was created before it.
- Keep PR #4's property: a backlog over 200 is caught up over several syncs, oldest first, with no gap.
- A sync can never get stuck, even when 200 or more stored games fall inside the lookback window.

**Non-Goals:** a migration to store creation times; Chess.com (its archives are by end time, so it does not have this
bug); changing the cap.

## Decisions

1. **Lookback window of 30 days by creation time.** `since` sent to Lichess = cursor − 30 days. Covers every live
   game and most correspondence games.
   - _Alternative: drop `since` (first version of this PR)._ Returns the newest 200, which brings back the gap loss
     that PR #4 fixes. Rejected.
   - _Alternative: a creation-time cursor._ Needs a migration and still misses games that were in progress at the
     last sync and were created before the newest stored game. Rejected.
2. **Skip stored games by id, not by `playedAt > cursor`.** The synchronizer passes `isStored(id)` (repository
   lookup) in the source options; it is optional so other sources and fakes keep working, and without it the Lichess
   source falls back to `playedAt > since`. Filtering by id also keeps a game whose end time is before the cursor but
   that was never stored (for example, it was beyond the cap of an earlier sync while a long game moved the cursor).
3. **Page until `max` new games or the end.** If a page holds `max` games, the next request uses `since` = creation
   time of the last game in the page (inclusive; ids already seen are skipped). If all games of a page share that
   creation time, `since` moves 1 ms forward, so each request makes progress and the loop always ends. There is no
   page limit: a limit could stop before any new game and make the sync stuck again.
4. **`fetched` counts only games the source returns** (not stored ones), as before.

## Risks / Trade-offs

- [A game that finished more than 30 days after it was created, and more than 30 days after the cursor's game
  ended, is still missed] → Accepted; a much longer window costs more downloads on every sync.
- [Each incremental sync streams all Lichess games created in the 30 days before the cursor (Lichess streams about
  20–60 games/s), so very active players get slower syncs] → Accepted for correctness; the requests are sequential
  and Lichess is not rate limited here.
- [Depends on PR #4] → This branch merges `fix-bug-games-01`; PR #4 must merge first.
