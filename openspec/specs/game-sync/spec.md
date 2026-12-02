# game-sync Specification

## Purpose
Fetches the user's own finished online games from Lichess and Chess.com for the usernames configured in settings,
stores each game once, and keeps later syncs incremental. Also detects the user's current ratings on a source for
onboarding, and exports Lichess study PGN for imports. Every sync ends by re-reviewing all stored games (see
`game-review`).

## Requirements

### Requirement: Sync endpoint
The system SHALL expose `POST /api/games/sync`, which syncs every source with a configured username and responds
`200` with a report `{ fetched, added, mistakes, gaps, errors }`.

#### Scenario: Both sources configured
- **WHEN** a Lichess and a Chess.com username are configured and each source returns one new game played by the user
- **THEN** the response is `200` with `{ fetched: 2, added: 2, mistakes: 0, gaps: 0, errors: [] }`
- **AND** both games are stored

#### Scenario: Report fields
- **WHEN** a sync completes
- **THEN** `fetched` is the total number of games the sources returned, `added` the number newly stored, `mistakes`
  and `gaps` the number of game reviews that changed to that kind during the re-review, and `errors` one message per
  failing source

### Requirement: Username required to sync
The system SHALL refuse a sync with `422` and `{ error: "Configure a Lichess or Chess.com username first" }` when
neither a Lichess nor a Chess.com username is configured, without contacting any source.

#### Scenario: No username
- **WHEN** `POST /api/games/sync` is called with no usernames in settings
- **THEN** the response is `422` with that error message
- **AND** no source is queried

#### Scenario: Only one username
- **WHEN** only a Chess.com username is configured
- **THEN** only Chess.com is queried and Lichess is skipped silently

### Requirement: Source failures are isolated
The system SHALL sync sources concurrently and, when one source fails, report it in `errors` as `"<source>: <message>"`
while still storing the games of the other sources and returning `200`.

#### Scenario: Lichess down
- **WHEN** Lichess fails with "lichess unavailable" and Chess.com returns one game
- **THEN** the response is `200` with `fetched: 1, added: 1` and `errors: ["lichess: lichess unavailable"]`
- **AND** the failing source contributes `0` to `fetched` and `added`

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

### Requirement: Per-sync cap

The system SHALL request at most 200 games per source per sync. On a first sync these are the most recent games; on an
incremental sync they are the oldest games played after the latest stored one, so later syncs continue from there.

#### Scenario: Many new games

- **WHEN** a source has more than 200 games newer than the latest stored one
- **THEN** only the 200 oldest of those are returned and considered

#### Scenario: Many games on a first sync

- **WHEN** no game of a source is stored and the source has more than 200 games
- **THEN** only the 200 most recent are returned and considered

### Requirement: Deduplication
The system SHALL identify a game by `<source>:<native id>` and SHALL NOT store a game whose id is already stored.

#### Scenario: Game returned again
- **WHEN** a source returns a game whose id is already stored
- **THEN** it counts in `fetched` but not in `added`, and the stored game is left unchanged

### Requirement: Only my finished games are stored
The system SHALL store a fetched game only when the configured username (compared case-insensitively) played White or
Black in it and its result is decisive or a draw; the side the user played is recorded with the game.

#### Scenario: Game of other players
- **WHEN** a source returns a game between two other players
- **THEN** it counts in `fetched` and is not stored

#### Scenario: Unfinished game
- **WHEN** a source returns a game with result `*`
- **THEN** it is not stored

#### Scenario: Username case
- **WHEN** the configured Chess.com username is `Me` and the game lists the player as `me`
- **THEN** the game is stored as played by the user

### Requirement: Stored game data
The system SHALL store, for each game, its source, URL, played time (ISO), my side, both player names, both ratings
when known, result (`1-0`, `0-1`, `1/2-1/2`), time class and PGN, and list stored games newest first (ties by id
descending).

#### Scenario: Listing order
- **WHEN** a Chess.com game from 2026-11-11 and a Lichess game from 2026-11-10 are stored
- **THEN** the Chess.com game is listed first

### Requirement: Lichess game export

The system SHALL fetch Lichess games from `/api/games/user/<username>` as NDJSON with the PGN embedded, without
openings, clocks or evals, passing `max` and, on incremental syncs, `since` (epoch milliseconds, 30 days before the
given date) with ascending date order (`sort=dateAsc`), and sending the configured Lichess token as a bearer token
when present. A full page is followed by a page from the creation time of its last game.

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

### Requirement: Lichess game mapping
The system SHALL keep only standard-variant Lichess games without a custom initial position, with a PGN, and whose
status is not `created`, `started`, `aborted` or `noStart`; the played time is the last move time (falling back to
creation time), the result comes from the winner (no winner means draw), missing player accounts are named
`Anonymous`, the time class is the Lichess speed and the URL is `https://lichess.org/<id>`.

#### Scenario: Variant and from-position games
- **WHEN** the export contains a standard game, a variant game, a from-position game and a drawn game
- **THEN** only the standard and drawn games are returned, the drawn one with result `1/2-1/2`

#### Scenario: Aborted games
- **WHEN** the export contains a game with status `aborted` and one with status `noStart`
- **THEN** neither is returned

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

### Requirement: Chess.com game mapping
The system SHALL keep only Chess.com games with rules `chess`, the standard initial setup (or none) and a PGN; the id
is the last URL segment, the played time is the end time, the result is `1-0`/`0-1` from the side whose result is
`win`, `1/2-1/2` for agreed, repetition, stalemate, insufficient material, 50-move and timeout-vs-insufficient, and
`*` otherwise.

#### Scenario: Non-standard game
- **WHEN** an archive contains a Chess960 or custom-setup game
- **THEN** it is skipped

### Requirement: Game sources are not rate limited

The system SHALL make game-source requests without a shared rate limiter: Lichess with sequential export requests
(one per page), Chess.com with sequential archive requests.

#### Scenario: Chess.com sync

- **WHEN** three archives are read on a first sync
- **THEN** they are requested one after another, newest first

### Requirement: Ratings detection endpoint
The system SHALL expose `GET /api/games/ratings?source=<lichess|chesscom>` returning `200` with the configured
username's current `{ bullet, blitz, rapid, classical }` ratings (absent keys omitted).

#### Scenario: Ratings found
- **WHEN** the Chess.com username is configured and the player has rapid 1190 and blitz 773
- **THEN** the response is `200` with `{ rapid: 1190, blitz: 773 }`

#### Scenario: No username
- **WHEN** no username is configured for the requested source
- **THEN** the response is `422` with `{ error: "No <source> username configured" }`

#### Scenario: Unknown player
- **WHEN** the source does not know the username
- **THEN** the response is `404` with `{ error: "<username> not found on <source>" }`

#### Scenario: Invalid source
- **WHEN** `source=fics`
- **THEN** the response is `400`

### Requirement: Rating sources
The system SHALL read Lichess ratings from the public user profile perfs (bullet, blitz, rapid, classical), and
Chess.com ratings from the player stats' last ratings, mapping `chess_bullet`, `chess_blitz`, `chess_rapid`, and
`chess_daily` to classical.

#### Scenario: Chess.com daily rating
- **WHEN** the Chess.com stats contain a daily rating of 1300
- **THEN** it is returned as `classical: 1300`

### Requirement: Lichess study export
The system SHALL fetch the PGN of a Lichess study from `/api/study/<studyId>.pgn`, or of one chapter from
`/api/study/<studyId>/<chapterId>.pgn`, with `Accept: application/x-chess-pgn` and the Lichess token as bearer token
when configured; `404` and `403` mean the study does not exist, other failures raise an error.

#### Scenario: Private study
- **WHEN** Lichess answers `403`
- **THEN** no PGN is returned, as for an unknown study

#### Scenario: Server error
- **WHEN** Lichess answers `500`
- **THEN** the fetch fails with "Lichess study export failed with status 500"

### Requirement: Sync from the games screen
The system SHALL offer a "Sync games" action on the games screen when at least one username is configured, show it
as busy while syncing, and afterwards refresh the review, performance and practice overview data and show a toast
summarising the report: "<n> new game(s): <m> mistake(s), <g> gap(s)", or when no game was added "No new games"
followed by ": <m> mistake(s), <g> gap(s)" when the re-review found any, followed by any source errors, as an error
toast when there are errors.

#### Scenario: Sync with new games
- **WHEN** a sync adds 2 games with 1 mistake and 0 gaps
- **THEN** the toast reads "2 new games: 1 mistake, 0 gaps"

#### Scenario: No new games after a repertoire edit
- **WHEN** a sync adds no game but the re-review finds 2 mistakes and 1 gap
- **THEN** the toast reads "No new games: 2 mistakes, 1 gap"

#### Scenario: Nothing new
- **WHEN** a sync adds no game and finds no mistake or gap
- **THEN** the toast reads "No new games"

#### Scenario: No username
- **WHEN** the sync answers `422`
- **THEN** a toast asks to add a Lichess or Chess.com username with an "Open settings" action

#### Scenario: No account connected
- **WHEN** no username is configured
- **THEN** the games screen shows "Connect your accounts" with a link to settings instead of the review tabs
