# Proposal

## Why

The daily goal, `practicedToday` and the streak are keyed by the UTC calendar day, so they roll over at UTC midnight
instead of the user's midnight. A user in UTC-8 who practices at 17:00 local time (01:00Z) lands on a new "today": the
goal resets mid-evening and the streak can break or double-count around local midnight.

## What Changes

- Daily activity is keyed by the calendar day in the server's local time zone (the process `TZ`, which the Docker
  compose example in the README already sets) instead of the UTC date.
- `practicedToday`, the session cap `dailyGoal − practicedToday` and the streak follow the same local day.
- Streak day stepping uses calendar arithmetic so DST transitions (23h/25h days) neither skip nor repeat a day.
- Already stored `daily_activity` rows are kept as they are (no data migration).

## Capabilities

### New Capabilities

### Modified Capabilities

- `practice-scheduling`: "Daily activity counting", "Streak" and "Practice overview endpoint" switch from the UTC day
  to the server's local calendar day.

## Impact

- `apps/server/src/domain/practice/daily-activity.ts` (`dayOf`, `streak`) and its tests; callers
  (`practice-answerer`, `practice-session-starter`, `practice-overview-reader`) unchanged.
- `apps/server/vitest.config.ts`: pin `TZ=UTC` so existing tests are deterministic on any machine.
- No API shape change; only which day a practice counts towards.
