# Spec Delta

## MODIFIED Requirements

### Requirement: Incremental sync

The system SHALL ask each source only for games played after the most recently played stored game of that source
played by the source's configured username (compared case-insensitively), and only keep games whose played time is
strictly later than it. Lichess is the exception, because its export filters by creation time: it is asked for games
created up to 30 days before that game, and it keeps every game that is not already stored.

#### Scenario: Older game already stored

- **WHEN** a game played on 2026-11-01 is stored and the source offers it plus one played on 2026-11-20
- **THEN** only the 2026-11-20 game is fetched and added (`fetched: 1, added: 1`)

#### Scenario: First sync

- **WHEN** no game of a source is stored
- **THEN** the source is asked for its most recent games without a lower date bound

#### Scenario: Backlog larger than the cap

- **WHEN** 250 games were played on a source after its latest stored game and two syncs run
- **THEN** the first sync adds the 200 oldest of them and the second sync adds the remaining 50, so no game is skipped

#### Scenario: Username changed

- **WHEN** games of the Chess.com username `old` are stored, the username is changed to `new` and no game of `new` is
  stored
- **THEN** Chess.com is asked for the most recent games of `new` without a lower date bound

#### Scenario: Lichess game created earlier but finished later

- **WHEN** the latest stored Lichess game ended on 2026-11-19 and Lichess has a game created on 2026-11-10 that ended
  on 2026-11-25
- **THEN** the sync fetches and adds that game

#### Scenario: Stored Lichess games fill the lookback window

- **WHEN** 250 stored Lichess games were created in the 30 days before the latest stored game, and Lichess has one
  new game created after them
- **THEN** the sync fetches and adds the new game (`fetched: 1, added: 1`), and the stored games are not counted

### Requirement: Lichess game export

The system SHALL fetch Lichess games from `/api/games/user/<username>` as NDJSON with the PGN embedded, without
openings, clocks or evals, passing `max` and, on incremental syncs, `since` (epoch milliseconds, 30 days before the
given date) with ascending date order (`sort=dateAsc`), and sending the configured Lichess token as a bearer token
when present. When a page holds `max` games and fewer than `max` new games are collected, the next page starts at the
creation time of the last game of the page.

#### Scenario: Request shape

- **WHEN** games of `Me` are requested with `max: 100` and a token is configured
- **THEN** the request is `/api/games/user/Me?max=100&pgnInJson=true&opening=false&clocks=false&evals=false` with
  `Accept: application/x-ndjson` and `Authorization: Bearer <token>`

#### Scenario: Incremental request

- **WHEN** games of `Me` are requested with `max: 5` since 2026-11-29T10:05:00Z
- **THEN** the request adds `since=<epoch ms of 2026-10-30T10:05:00Z>&sort=dateAsc`

#### Scenario: Paging past stored games

- **WHEN** games are requested with `max: 2` and the first page holds only stored games
- **THEN** the source requests the next page from the creation time of the last game, until it has 2 games that are
  not stored or a page holds fewer than 2 games

#### Scenario: Unknown player

- **WHEN** Lichess answers `404`
- **THEN** the source fails with "Lichess player <username> not found"

#### Scenario: Server error

- **WHEN** Lichess answers any other non-success status
- **THEN** the source fails with "Lichess responded <status>"

### Requirement: Game sources are not rate limited

The system SHALL make game-source requests without a shared rate limiter: Lichess with sequential export requests
(one per page), Chess.com with sequential archive requests.

#### Scenario: Chess.com sync

- **WHEN** three archives are read on a first sync
- **THEN** they are requested one after another, newest first
