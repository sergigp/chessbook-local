# model-games-and-plans Specification

## Purpose
Give the user master-level context for a position: the masters games that went through it (with a viewer that opens
each game at that position) and the typical plans of a side, derived from the most played masters line and phrased
as short sentences with an arrow. Data comes from the Lichess masters explorer, cached locally.

## Requirements

### Requirement: Model games list endpoint

The system SHALL expose `GET /api/positions/model-games?line=<uci,...>` answering 200 with the masters explorer's top
games (up to 15) for the position reached by `line`, each with `id`, `white`, `black`, optional `whiteRating`,
`blackRating`, `year`, a `result` and a `url`.

#### Scenario: List games

- **WHEN** the masters explorer lists top games for the position
- **THEN** each game is returned with its players, ratings and year
- **AND** `result` is `1-0` when White won, `0-1` when Black won and `1/2-1/2` otherwise
- **AND** `url` is `https://lichess.org/import/master/<id>/white`

#### Scenario: No masters data

- **WHEN** masters data for the position is unavailable
- **THEN** the response is 200 with an empty list

#### Scenario: Network budget

- **WHEN** masters data for the position is not cached and fetching it takes longer than 2.5 seconds
- **THEN** the response is 200 with an empty list, while the fetch continues in the background

#### Scenario: Illegal line

- **WHEN** the line is illegal
- **THEN** the response is 400 with `{ "error": "Illegal line" }`

### Requirement: Model game endpoint

The system SHALL expose `GET /api/positions/model-games/:id` for an 8-character alphanumeric id, answering 200 with
the game's metadata read from its PGN tags and the PGN itself, cached locally without expiry.

#### Scenario: Known game

- **WHEN** the masters PGN of the game is available
- **THEN** the response has `white`/`black` from the White/Black tags (`?` when missing), ratings from
  WhiteElo/BlackElo, `year` from the first four characters of Date, `result` from the Result tag (`1/2-1/2` unless
  `1-0` or `0-1`), `url` and `pgn`

#### Scenario: Unknown or unavailable game

- **WHEN** Lichess answers 404 for the game
- **THEN** the response is 404 with `{ "error": "Model game not found" }`
- **AND WHEN** instead the PGN is not cached and cannot be fetched (offline, an error status other than 404, rate
  limited)
- **THEN** the response is 503 with `{ "error": "Model game is unavailable" }`

#### Scenario: Network budget

- **WHEN** the PGN is not cached and fetching it takes longer than 2.5 seconds
- **THEN** the response is 503 with `{ "error": "Model game is unavailable" }`, while the fetch continues in the
  background so a later request is answered from the cache

#### Scenario: Malformed id

- **WHEN** the id is not exactly 8 letters or digits
- **THEN** the response is 400

### Requirement: Plans endpoint
The system SHALL expose `GET /api/positions/plans?line=<uci,...>&side=<white|black>` answering 200 with
`{ plans, pending }`: the typical plans of `side` from the position reached by `line`, and whether they were derived
from incomplete masters data that is still being fetched.

#### Scenario: Plans after 1.e4 c5
- **WHEN** plans are requested for White after 1.e4 c5
- **THEN** the response lists plans such as "The kingside knight usually develops to f3", "A common pawn move is d4"
  and "The knight on f3 generally recaptures the pawn on d4"
- **AND** `pending` is `false`

#### Scenario: Missing side
- **WHEN** `side` is missing or invalid
- **THEN** the response is 400

#### Scenario: Illegal line
- **WHEN** the line is illegal
- **THEN** the response is 400 with `{ "error": "Illegal line" }`

### Requirement: Masters main line
The system SHALL derive plans from the most played masters line starting at the position, following the move with
the most games at each step, for at most 12 plies and stopping where masters data is missing or has fewer than 10
games.

#### Scenario: Rare position
- **WHEN** the masters explorer has fewer than 10 games at the starting position
- **THEN** no plans are returned

#### Scenario: Network budget
- **WHEN** following the line over the network takes longer than 2.5 seconds
- **THEN** plans are derived from the part of the line that is cached, while the fetches continue in the background
- **AND** the response has `pending` set to `true`

### Requirement: Plan weighting
The system SHALL consider, at each main-line position where `side` is to move, every masters move there with weight
P(reaching the position along the main line) × the move's share of games at that position, adding up weights of the
same from→to move (and of castling to the same wing) across positions.

#### Scenario: Recurring move
- **WHEN** the same move from→to appears at two main-line positions
- **THEN** a single plan is listed with the summed frequency, capped at 1

#### Scenario: Other side ignored
- **WHEN** plans are requested for Black
- **THEN** only positions where Black is to move contribute

### Requirement: Plan selection
The system SHALL keep plans with frequency of at least 0.05, sorted by decreasing frequency, at most 7.

#### Scenario: Limit
- **WHEN** more than 7 ideas qualify
- **THEN** only the 7 most frequent are returned

### Requirement: Plan sentences
The system SHALL describe each plan with `from`, `to`, a sentence `text` and its emphasised ending `emphasis`, applying
the first matching rule: castling, recapture, pawn move, other capture, piece move.

#### Scenario: Text ends with emphasis
- **WHEN** any plan is returned
- **THEN** its `text` ends with its `emphasis`

### Requirement: Capture and pawn plan sentences
The system SHALL phrase castling as "White/Black typically castles kingside/queenside", a capture on the square the
opponent's main-line move just captured on as "The <piece> on <from> generally recaptures the <piece> on <to>", a pawn
move as "A common pawn move is <san>" or "A common pawn capture is <san>" (SAN without check marks), and any other
capture as "The <piece> on <from> often captures the <piece> on <to>".

#### Scenario: Recapture
- **WHEN** in the Open Sicilian Black plays ...cxd4 on the main line and White's knight on f3 takes on d4
- **THEN** the plan reads "The knight on f3 generally recaptures the pawn on d4" with emphasis "recaptures the pawn
  on d4"

#### Scenario: Castling
- **WHEN** White castles kingside in half of the games at a main-line position reached with certainty
- **THEN** a plan "White typically castles kingside" from e1 to g1 with frequency 0.5 is returned

### Requirement: Piece move plan sentences
The system SHALL phrase a non-capturing piece move as "The queenside/kingside knight usually develops to <to>" for a
knight leaving b/g on its home rank, "The light/dark-squared bishop typically develops to <to>" for a bishop leaving
c/f on its home rank, "The queen often goes to <to>", "The rook on <from> often moves to <to>", "The king often steps
to <to>", and otherwise "The <piece> on <from> often goes to <to>".

#### Scenario: Bishop development
- **WHEN** White's main-line move is Bc1-g5
- **THEN** the plan reads "The dark-squared bishop typically develops to g5"

#### Scenario: Developed piece
- **WHEN** White's bishop on c4 goes to b3
- **THEN** the plan reads "The bishop on c4 often goes to b3"

### Requirement: Plans in the web app
The web app SHALL request plans for the repertoire side at the current builder position only while plans are shown,
SHALL refetch them every 1.5 seconds while the answer is pending (at most 40 times), and SHALL keep a complete
(non-pending) answer for the rest of the session.

#### Scenario: Plans toggled on
- **WHEN** the user enables plans in the builder
- **THEN** plans for the repertoire side are fetched once per position

#### Scenario: Partial plans
- **WHEN** the plans answer for a position is pending
- **THEN** the builder shows the partial plans and refetches them until an answer is no longer pending

### Requirement: Model games panel
The web app SHALL show a "Model games" panel listing the master games that reached the current position, with both
players (swatch, name, rating), the result ("White won", "Black won", "Draw") and the year, usable as a side panel
with a close button or bare inside a dialog.

#### Scenario: Loading
- **WHEN** the list is loading
- **THEN** four skeleton rows are shown

#### Scenario: No games
- **WHEN** the list is empty
- **THEN** an empty state "No master games here" suggests trying an earlier move

#### Scenario: Error
- **WHEN** the list request fails
- **THEN** an empty state "Model games are unavailable" shows the error message

### Requirement: Model game viewer
The web app SHALL open a game in a read-only board viewer titled with the players' surnames, subtitled with year and
result, that plays the PGN main line from the initial position (stopping at the first unplayable move) and starts at
the ply where the game reaches the current position, transpositions included.

#### Scenario: Transposition
- **WHEN** the game reaches the current position by a different move order
- **THEN** the viewer starts at the ply where that position first occurs

#### Scenario: Position never reached
- **WHEN** the game never reaches the current position
- **THEN** the viewer starts at the ply equal to the current line length (capped at the game length)

#### Scenario: Back to position
- **WHEN** the viewer is at a ply other than the starting one and the start is past the first ply
- **THEN** a "Back to your position" button returns to it

#### Scenario: Game not loadable
- **WHEN** the game detail fails to load
- **THEN** "This game could not be loaded." is shown, with an "Open on Lichess" link always available

### Requirement: Viewer navigation
The web app SHALL navigate the viewer with first/previous/next/last buttons, a clickable move list, ArrowLeft /
ArrowRight / Home / End keys (not while typing in a field and not with modifier keys, without also moving the board
behind it), and a "Play through" toggle advancing one move every 900 ms until paused or the end.

#### Scenario: Play through
- **WHEN** the user presses "Play through"
- **THEN** the board advances one ply every 900 ms and the button reads "Pause" until the last move

#### Scenario: Keyboard
- **WHEN** the viewer is open and the user presses ArrowRight
- **THEN** the viewer advances one ply and the builder does not react to the key
