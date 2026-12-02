## MODIFIED Requirements

### Requirement: Incremental sync

The system SHALL ask each source only for games played after the most recently played stored game of that source,
and only keep games whose played time is strictly later than it.

#### Scenario: Older game already stored

- **WHEN** a game played on 2026-11-01 is stored and the source offers it plus one played on 2026-11-20
- **THEN** only the 2026-11-20 game is fetched and added (`fetched: 1, added: 1`)

#### Scenario: First sync

- **WHEN** no game of a source is stored
- **THEN** the source is asked for its most recent games without a lower date bound

#### Scenario: Backlog larger than the cap

- **WHEN** 250 games were played on a source after its latest stored game and two syncs run
- **THEN** the first sync adds the 200 oldest of them and the second sync adds the remaining 50, so no game is skipped

### Requirement: Per-sync cap

The system SHALL request at most 200 games per source per sync. On a first sync these are the most recent games; on an
incremental sync they are the oldest games played after the latest stored one, so later syncs continue from there.

#### Scenario: Many new games

- **WHEN** a source has more than 200 games newer than the latest stored one
- **THEN** only the 200 oldest of those are returned and considered

#### Scenario: Many games on a first sync

- **WHEN** no game of a source is stored and the source has more than 200 games
- **THEN** only the 200 most recent are returned and considered

### Requirement: Lichess game export

The system SHALL fetch Lichess games from `/api/games/user/<username>` as NDJSON with the PGN embedded, without
openings, clocks or evals, passing `max` and, on incremental syncs, `since` in epoch milliseconds with ascending date
order (`sort=dateAsc`), and sending the configured Lichess token as a bearer token when present.

#### Scenario: Request shape

- **WHEN** games of `Me` are requested with `max: 100` and a token is configured
- **THEN** the request is `/api/games/user/Me?max=100&pgnInJson=true&opening=false&clocks=false&evals=false` with
  `Accept: application/x-ndjson` and `Authorization: Bearer <token>`

#### Scenario: Incremental request

- **WHEN** games of `Me` are requested with `max: 5` since a date
- **THEN** the request adds `since=<epoch ms>&sort=dateAsc`

#### Scenario: Unknown player

- **WHEN** Lichess answers `404`
- **THEN** the source fails with "Lichess player <username> not found"

#### Scenario: Server error

- **WHEN** Lichess answers any other non-success status
- **THEN** the source fails with "Lichess responded <status>"

### Requirement: Chess.com archives

The system SHALL fetch Chess.com games from the public monthly archives of the lowercased username. On a first sync it
reads the last 3 archives newest first and keeps the most recent games up to the maximum. Otherwise it reads every
archive from the month of the latest stored game onward, oldest first, and keeps the oldest games after that time up to
the maximum. Reading stops once the maximum is collected. Requests send a fixed `User-Agent` and
`Accept: application/json`.

#### Scenario: First sync

- **WHEN** a player has many monthly archives and no Chess.com game is stored
- **THEN** only the last 3 archives are read

#### Scenario: Since a date

- **WHEN** the latest stored Chess.com game was played in a given month
- **THEN** only archives of that month and later are read, and only games ending after that time are kept

#### Scenario: Enough games

- **WHEN** the newest archive already holds the requested maximum of games on a first sync
- **THEN** older archives are not requested

#### Scenario: Enough games since a date

- **WHEN** the oldest archive since the latest stored game already holds the requested maximum of newer games
- **THEN** newer archives are not requested and the oldest games up to the maximum are returned

#### Scenario: Unknown player

- **WHEN** the archives list answers `404`
- **THEN** the source fails with "Chess.com player <username> not found"

#### Scenario: Missing month

- **WHEN** a single monthly archive answers `404`
- **THEN** it is treated as empty

#### Scenario: Server error

- **WHEN** Chess.com answers a non-success status other than `404`
- **THEN** the source fails with "Chess.com responded <status> for <path>"

### Requirement: Game sources are not rate limited

The system SHALL make game-source requests without a shared rate limiter: Lichess with a single export request per
sync, Chess.com with sequential archive requests.

#### Scenario: Chess.com sync

- **WHEN** three archives are read on a first sync
- **THEN** they are requested one after another, newest first
