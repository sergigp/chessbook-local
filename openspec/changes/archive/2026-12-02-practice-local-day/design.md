# Design

## Context

`dayOf(now)` returns `now.toISOString().slice(0, 10)` (UTC). `streak` walks back from `now` in 24h steps calling
`dayOf`. The app runs locally (or in Docker, where the README's compose example already sets `TZ`), so the server
process and the user normally share a time zone. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:** day key = local calendar day of the server process; DST-safe streak.

**Non-Goals:** per-request/browser time zone, a time-zone setting, migrating stored rows.

## Decisions

- **Server-local day, not a client-supplied zone.** `dayOf` formats `getFullYear/getMonth/getDate`. Alternative: send
  the browser's IANA zone/offset on answer, session start and overview — it would change three API contracts and the
  web client for a single-user local app whose server shares the user's machine. Rejected as out of scope; Docker
  users set `TZ` (already documented in the README compose example).
- **Calendar arithmetic for the streak.** Step back from today's `YYYY-MM-DD` key by parsing it as a UTC date and
  subtracting one day, instead of subtracting 24h from an instant, so 23h/25h DST days never skip or repeat a day.
- **Deterministic tests.** Pin `TZ=UTC` in the server vitest config (existing tests assume UTC dates); the new tests
  switch `process.env.TZ` (Node honours runtime changes) to `America/Los_Angeles` / a DST zone and restore it.
- **No data migration.** Existing rows were keyed by UTC day; at most the day of the switch is attributed to a
  neighbouring date. Conservative choice: keep them.

## Risks / Trade-offs

- [Docker without `TZ` stays UTC] → same as today's behaviour; README compose example already sets `TZ`.
- [Server and browser in different zones] → day follows the server; acceptable for a local single-user app.
- [One-off shift on the switch day] → at most one day's count lands on the adjacent date; streak unaffected in practice.
