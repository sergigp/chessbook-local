# Design

## Context

Games are stored per source with `white`/`black` names and `mySide`. Settings hold one username per source. The
synchronizer, reviewer, performance reporter and importer all read `GameRepository.list()` / `findLatest(source)`
without looking at settings (except the synchronizer for the username).

## Goals / Non-Goals

**Goals:** correct sync cursor after a username change; old account's games stop feeding review, performance and
import.

**Non-Goals:** deleting stored games; changing the web UI or API shapes; a migration.

## Decisions

- **Keep, don't delete, games of a previous username.** Deleting is destructive and irreversible (reviews/history
  lost; a typo in the username would wipe data). Filtering is reversible: switching back restores everything.
  Alternative considered: delete on username change in the settings manager — rejected for the above and because it
  couples settings to games.
- **"My game" = played by the configured username of its source.** Pure helper `isMyGame(game, settings)` in
  `domain/games/game.ts`, using `usernameFor` and `mySideIn` (case-insensitive, same rule as storing). Services that
  read games load settings and filter. Alternative: filter in SQL with a username parameter on `list()` — rejected to
  keep the repository simple; the game count is small.
- **Cursor:** `GameRepository.findLatest(source, username)` filters in SQL on `lower(white)` or `lower(black)` equal
  to the lowercased username, so the cursor ignores other accounts' games.
- **Reviewer `reviewAll` skips non-mine games** and leaves their stored review untouched (they are hidden anyway, and
  if the username is restored the next sync re-reviews them).
- **Wiring:** performance reporter and importer get the settings repository (additive change in `main.ts`).

## Risks / Trade-offs

- [Old games stay in the database] → harmless, small; reversible behaviour is preferred over data loss.
- [Same person playing both sides with two accounts in one game] → not a realistic case; `mySideIn` already decides.
