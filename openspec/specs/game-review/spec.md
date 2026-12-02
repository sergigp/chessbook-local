# game-review Specification

## Purpose
Compares the user's stored online games with their repertoires to find where each game left the repertoire: a
mistake (the user deviated from a saved move) or a gap (the opponent played a move common enough to need an answer
the repertoire lacks). Exposes the review list, win/draw/loss performance per repertoire line, building a repertoire
from the most played moves of the games, and the games screen that presents all of this.

## Requirements

### Requirement: Reviews are recomputed on every sync
The system SHALL re-review every stored game at the end of each sync, store the new review only when it differs
(repertoire, kind, ply or expected move), and count in the sync report only reviews that changed to `mistake` or
`gap`.

#### Scenario: Unchanged review
- **WHEN** a stored game already has the review the current repertoires produce
- **THEN** a later sync leaves it untouched and reports `mistakes: 0, gaps: 0`

#### Scenario: Repertoire edited between syncs
- **WHEN** repertoire moves change and no sync runs
- **THEN** stored reviews keep their previous outcome until the next sync

### Requirement: Matching repertoire
The system SHALL review a game only against repertoires of the side the user played that have at least one enabled
own move, and pick the one the game followed for the most plies (the first one on ties); a game with no such
repertoire has no review.

#### Scenario: Longest followed repertoire
- **WHEN** two White repertoires exist, one with `1.d4` and one with `1.e4 e5 2.Nf3 Nc6 3.Bb5`, and the game went
  `1.e4 e5 2.Nf3 Nc6 3.Bc4`
- **THEN** the game is reviewed against the second one as a mistake at ply 4 expecting `f1b5`

#### Scenario: No repertoire for my side
- **WHEN** the user played Black and only White repertoires exist
- **THEN** the game has no review

### Requirement: Following the repertoire
The system SHALL walk the game's main line from the standard start, stopping at the first illegal move, and treat it
as inside the repertoire while each of my moves is one of my enabled saved moves in that position and each opponent
move reaches a position where I have an enabled saved move (by position, so transpositions count).

#### Scenario: Whole game inside
- **WHEN** every ply of the game stays inside the repertoire
- **THEN** the review has kind `none` and no ply

### Requirement: Mistake detection
The system SHALL classify a game as `mistake` at the first ply where, at my turn in a position with saved moves, I
played none of them, recording that ply and the first saved move as the expected move.

#### Scenario: Wrong move
- **WHEN** the White repertoire has `1.e4 e5 2.Nf3` and the game went `1.e4 e5 2.Bc4`
- **THEN** the review is `{ kind: mistake, ply: 2, expectedUci: g1f3 }`

### Requirement: Expected move due after a mistake
The system SHALL make the practice card of the expected saved move due now whenever a game's review newly becomes a
mistake.

#### Scenario: Card due in the future
- **WHEN** a sync finds a new mistake whose expected move's card is due on 2026-12-20
- **THEN** that card's due time becomes the current time

### Requirement: Leaving the repertoire on my turn
The system SHALL classify a game as `none` at the first ply where it is my turn in a position without any saved move
of mine.

#### Scenario: White repertoire without a first move
- **WHEN** the matched repertoire has no own move from the start position
- **THEN** the review is kind `none` at ply 0

### Requirement: Gap detection
The system SHALL, when an opponent move reaches a position where I have no saved move, classify the game as `gap` at
that ply if the position is needed and as `none` otherwise.

#### Scenario: Unneeded novelty
- **WHEN** the opponent's unprepared move reaches a position that is not needed
- **THEN** the review is kind `none` at that ply

### Requirement: Needed position
The system SHALL deem a position needed when its incidence, the product of the explorer share of every opponent move
up to and including the one reaching it, is at least the repertoire's coverage threshold (or the global one when the
repertoire has none); explorer data is read only from cache, for the user's rating band.

#### Scenario: Common unprepared reply
- **WHEN** the repertoire has `1.e4 e5 2.Nf3`, explorer data after `1.e4` gives `c5` 40 of 91 games and the game went
  `1.e4 c5`
- **THEN** the review is `{ kind: gap, ply: 1 }`

#### Scenario: Rare reply
- **WHEN** `a5` was played in 1 of 1000 explorer games and the game went `1.e4 a5`
- **THEN** the review is `{ kind: none, ply: 1 }`

### Requirement: Unknown incidence
The system SHALL, when any opponent move share along the line is unknown, deem the position needed only if it is
reached before ply 16.

#### Scenario: Early novelty without explorer data
- **WHEN** a Black repertoire covers only `1.e4 c5`, the game started `1.d4` and nothing is cached for the start
  position
- **THEN** the review is `{ kind: gap, ply: 0 }`

#### Scenario: Late novelty without explorer data
- **WHEN** the unknown novelty happens at ply 16 or later
- **THEN** the review kind is `none`

### Requirement: Review list endpoint
The system SHALL expose `GET /api/games/review?kind=<mistake|gap>` returning `200` with the stored games whose review
is a mistake or gap at a ply, newest first, optionally filtered by kind; an unknown kind answers `400`.

#### Scenario: Both kinds
- **WHEN** a mistake game from 2026-11-02, a gap game from 2026-11-03 and a `none` game are stored
- **THEN** the list holds the gap then the mistake, and not the `none` game

#### Scenario: Filter
- **WHEN** `kind=mistake`
- **THEN** only mistakes are listed

#### Scenario: Unknown kind
- **WHEN** `kind=blunder`
- **THEN** the response is `400`

### Requirement: Review item content
The system SHALL describe each listed game with game id, source, URL, played time, my side, opponent name and rating
(when known), my result (`win`/`loss`/`draw`), repertoire id, kind, the line before the deviation in UCI and SAN, the
played move in UCI and SAN, the expected move in UCI and SAN for mistakes, the incidence for gaps (computed at list
time from cached explorer data, absent when unknown) and the name of the deepest known opening along the line up to
and including the played move.

#### Scenario: Gap item
- **WHEN** the gap game `1.e4 c5` (lost as White against a 1400 opponent) is listed and the explorer gives `c5` 40%
- **THEN** the item has `line: [e2e4]`, `playedUci: c7c5`, `playedSan: c5`, `incidence: 0.4`,
  `opponentRating: 1400`, `result: loss` and `openingName: "Sicilian Defense"`

### Requirement: Performance endpoint
The system SHALL expose `GET /api/games/performance` returning `200` with win/draw/loss statistics of reviewed games:
each reviewed game is reduced to the plies it played inside its repertoire (all plies when it never left), grouped
per side by position, and assigned to the deepest position it reached that at least 3 not-yet-assigned games share;
games that fit no such group are left out and unreviewed games are ignored.

#### Scenario: Deepest shared position
- **WHEN** three White games followed the Ruy Lopez to `3.Bb5`, one followed `1.e4 e5 2.Nf3` and two left at
  `1.e4 c5`
- **THEN** the report has a Ruy Lopez group with 3 games and a `1.e4` group with the other 3 games

### Requirement: Performance entry content
The system SHALL give each performance group its side, the line to the position in UCI and SAN (taken from the newest
game in the group's position), the opening name when known, the number of games, wins, draws and losses from my
point of view, and a score of `(wins + draws / 2) / games`, sorted by games descending then by line length
descending.

#### Scenario: Score
- **WHEN** a group has 1 win, 1 draw and 1 loss
- **THEN** its score is `0.5`

### Requirement: Import a repertoire from games endpoint
The system SHALL expose `POST /api/games/import-repertoire` with `{ repertoireId, source?: "lichess"|"chesscom"|"all"
(default "all"), minGames?: integer 1..1000 (default 3) }`, answering `200` with `{ added, removed: 0 }`, `404` with
`{ error: "Repertoire <id> not found" }` for an unknown repertoire, and `400` for an invalid body.

#### Scenario: Unknown repertoire
- **WHEN** `repertoireId` is `missing`
- **THEN** the response is `404` with `{ error: "Repertoire missing not found" }`

#### Scenario: Invalid minimum
- **WHEN** `minGames` is `0`
- **THEN** the response is `400`

### Requirement: Repertoire built from most played moves
The system SHALL count, per position, in how many distinct games each move was played within the first 20 plies (a
repeat inside one game counts once), over the stored games of the repertoire's side and requested source, then walk
from the start up to 20 plies deep, visiting each position once: at my turn it adds my single most played move (ties
by UCI order), at the opponent's turn every reply, each only if played in at least `minGames` games.

#### Scenario: Default minimum
- **WHEN** a White repertoire holds `1.e4` and five White games went `1.e4 e5 2.Nf3 Nc6 3.Bc4`, `…3.Bb5`, `…3.d4`,
  `1.e4 c5 2.Nf3` and `1.e4 e5 2.Bc4`
- **THEN** `e7e5`, `g1f3` and `b8c6` are added (`added: 3`) and nothing after `2…Nc6`

#### Scenario: One source with a custom minimum
- **WHEN** a Black repertoire is built from Lichess only with `minGames: 2` and two Lichess games went `1.d4 Nf6`
  while three Chess.com games went `1.d4 d5`
- **THEN** `d2d4` (opponent) and `g8f6` (mine) are added

#### Scenario: Nothing new
- **WHEN** no move reaches the minimum
- **THEN** the response is `{ added: 0, removed: 0 }`

#### Scenario: Repetition inside one game
- **WHEN** an empty White repertoire is built with the default minimum from a single game that went
  `1.Nf3 Nf6 2.Ng1 Ng8` three times
- **THEN** nothing is added (`added: 0`)

### Requirement: Imported moves
The system SHALL skip moves already in the repertoire (same position and move) while still walking through them, and
store the other chosen moves as enabled, imported, and marked as mine or the opponent's. At my turn in a position where
the repertoire already has an own move (enabled or disabled), the system SHALL add no other own move and SHALL walk on
only through the stored own moves played at least `minGames` times.

#### Scenario: Stored first move
- **WHEN** the repertoire already holds `1.e4` and games repeat it
- **THEN** `1.e4` is not added again but the replies after it are

#### Scenario: Different own move already stored
- **WHEN** a White repertoire holds `1.e4 e5 2.Nf3` and three games went `1.e4 e5 2.Bc4 Nf6`
- **THEN** nothing is added (`added: 0`): neither `2.Bc4` nor the reply `2…Nf6`

### Requirement: Import from games in repertoire settings
The system SHALL let the user import moves from their online games from the repertoire settings, using all sources
and a minimum of 3 games, and report "Added <n> move(s) from your games" or, when nothing was added, "No new moves:
sync your games first, or you already have them all".

#### Scenario: Nothing to add
- **WHEN** the import adds no moves
- **THEN** a neutral toast suggests syncing games first

### Requirement: Ratings detection in rating fields
The system SHALL let the user detect their Chess.com rating, choosing the first available of rapid, blitz, classical,
bullet and setting the Chess.com rating system and that time control, or showing "No rated games found on Chess.com."
when none is available.

#### Scenario: Rapid and blitz available
- **WHEN** detection returns rapid 1190 and blitz 773
- **THEN** the rating 1190 with time control rapid is applied

### Requirement: Games screen tabs
The system SHALL show the games screen at `/games` with tabs Mistakes, Gaps and Performance (Mistakes and Gaps with
counts once loaded), select the first row of the active tab by default, and show the selected row's position on a
non-movable board oriented to my side with its move list and opening name.

#### Scenario: Switch tab
- **WHEN** the user switches tab
- **THEN** the selection resets to the first row of the new tab

### Requirement: Mistakes tab
The system SHALL list mistakes newest first titled "vs <opponent> (<rating>)" with "You played <played>, your
repertoire says <expected>", a result badge and the date ("Nov 28", with the year when not the current year); the
board shows the position before the mistake with a red arrow for the played move and a green arrow for the expected
move, with links to open the game on its site and to practice all due moves.

#### Scenario: Empty
- **WHEN** there are no mistakes
- **THEN** "No opening mistakes found" is shown with a "Sync games" button

### Requirement: Gaps tab
The system SHALL merge gap items with the same repertoire and same line including the opponent's move into one row,
showing the numbered SAN line, opening name, number of games and incidence ("<0.1%" below 0.1%, one decimal below
10%), sorted by games descending then incidence descending, using the latest game for the board and link; "Add a
response" opens the builder of that repertoire at the line.

#### Scenario: Two games with the same unanswered move
- **WHEN** two gap items share repertoire and line `1.e4 c5`
- **THEN** one row "1. e4 c5" with "2 games" is shown

### Requirement: Performance tab
The system SHALL list performance groups by games descending, named by opening name, else "Unnamed line", or "All
games as White/Black" for the starting position, with a win/draw/loss bar and the score percentage marked good at
55% or more and bad at 45% or less.

#### Scenario: Not enough games
- **WHEN** the performance report is empty
- **THEN** "Not enough games yet" is shown, explaining a line needs at least three synced games

### Requirement: Only games of the configured usernames count
The system SHALL review, list as mistakes or gaps, report performance for and build repertoires from only the stored
games played by the currently configured username of their source (compared case-insensitively). Stored games of
other usernames, or of a source with no configured username, are kept but ignored.

#### Scenario: Username changed
- **WHEN** a mistake game of the Chess.com username `old` is stored and the Chess.com username is changed to `new`
- **THEN** the review list, the performance report and import from games no longer use that game

#### Scenario: Username restored
- **WHEN** the Chess.com username is changed back to `old`
- **THEN** that game counts again
