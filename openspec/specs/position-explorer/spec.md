# position-explorer Specification

## Purpose
Report everything known about a position reached by a line in a repertoire: game statistics from the Lichess
explorer (for the user's rating band and for masters), candidate moves merged with saved repertoire moves, opening
names, engine evaluations and quality badges. External data is cached locally forever, fetched under a shared rate
limit and a short network budget, and streamed in the background while the client polls. Also covers the repertoire
browse tree view.

## Requirements

### Requirement: Position report endpoint
The system SHALL expose `GET /api/positions/report?repertoireId=<id>&line=<uci,uci,...>` answering 200 with a
position report for the position reached by playing `line` from the initial position (empty or absent `line` = the
initial position).

#### Scenario: Report a position
- **WHEN** a client requests the report for an existing repertoire and a legal line
- **THEN** the response is 200 with `epd`, `line`, `sanLine`, `sideToMove`, `myTurn`, `openingName`, `eco`,
  `incidence`, `results`, `masterResults`, `evaluation`, `evaluationPending`, `savedMoves`, `candidates` and `pending`
- **AND** `myTurn` is true exactly when the side to move equals the repertoire side

#### Scenario: Unknown repertoire
- **WHEN** `repertoireId` does not identify a repertoire
- **THEN** the response is 404 with `{ "error": "Repertoire not found" }`

#### Scenario: Illegal line
- **WHEN** the line contains a move that is illegal in the position it is played from
- **THEN** the response is 400 with `{ "error": "Illegal line" }`

#### Scenario: Malformed query
- **WHEN** `repertoireId` is missing or empty or longer than 64 characters, or `line` contains an item that is not
  standard UCI (`[a-h][1-8][a-h][1-8][qrbn]?`), has more than 200 moves or is longer than 1200 characters
- **THEN** the response is 400

### Requirement: Line parameter
The system SHALL accept positions as a comma-separated list of standard UCI moves (castling as the king moving two
squares) played from the initial position, and SHALL key positions by normalised EPD.

#### Scenario: Empty line
- **WHEN** `line` is the empty string or omitted
- **THEN** the position is the initial position and `sanLine` is empty

#### Scenario: SAN line
- **WHEN** the line `e2e4,e7e5` is reported
- **THEN** `sanLine` is `["e4","e5"]` and `sideToMove` is `white`

### Requirement: Rating band
The system SHALL query Lichess band statistics using two adjacent rating buckets from
{0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500} and two speeds derived from the user's settings.

#### Scenario: Rating conversion
- **WHEN** the configured rating system is `lichess`, `chesscom`, `fide` or `uscf`
- **THEN** the rating used is the rating itself (lichess), +200 below 1500 / +100 above 2000 / +150 otherwise
  (chesscom), +250 (fide), +200 (uscf)

#### Scenario: Bucket selection
- **WHEN** the converted rating lies in the lower half of its bucket and the bucket is not the lowest
- **THEN** the band is the previous bucket and the rating's bucket
- **AND** otherwise the band is the rating's bucket and the next one; ratings at or above 2500 use 2200 and 2500;
  ratings below 1000 use 0 and 1000

#### Scenario: Default band
- **WHEN** settings are the defaults (blitz, rating that converts to 1500)
- **THEN** the band is ratings 1400,1600 with speeds blitz,rapid

#### Scenario: Speeds
- **WHEN** the time control is bullet, blitz, rapid or classical
- **THEN** speeds are bullet+blitz, blitz+rapid, rapid+classical, rapid+classical respectively

### Requirement: Explorer statistics
The system SHALL report the band results (`results`) and masters results (`masterResults`) of the position as White /
draws / Black game counts, using all-zero results when the data is unavailable.

#### Scenario: Missing explorer data
- **WHEN** neither cached nor fetched explorer data exists for the position
- **THEN** `results` and `masterResults` are `{white:0, draws:0, black:0}` and `candidates` only contains saved moves

### Requirement: Explorer cache and network budget
The system SHALL read band explorer, masters explorer and the position evaluation from the local cache first and,
when any is missing, wait for the network at most 2.5 seconds before answering with whatever is cached.

#### Scenario: Everything cached
- **WHEN** band, masters and evaluation data are cached for the position
- **THEN** the report is answered without network access and `pending` is false

#### Scenario: Budget exceeded
- **WHEN** fetching missing data takes longer than the budget
- **THEN** the report uses only cached data, the fetches keep running in the background and their results are
  cached for later requests

#### Scenario: Cache lifetime
- **WHEN** explorer data has been fetched once for a source, position and rating band
- **THEN** it is cached without expiry, separately per source (band / masters) and per rating band

### Requirement: Pending explorer data
The system SHALL queue a background fetch for each missing explorer source of the reported position, except a source
whose fetch failed less than a minute ago, and SHALL set `pending` to true while any such fetch is queued or in flight.

#### Scenario: No data yet
- **WHEN** the explorer has no data for the initial position
- **THEN** the report is 200 with `pending: true` and no candidates
- **AND** background fetches are queued for the band explorer (with the current rating band) and the masters explorer

#### Scenario: Deduplicated background fetches
- **WHEN** a background fetch is requested for a resource that is already queued, in flight, or cached
- **THEN** no additional network request is made for it

#### Scenario: Recently failed source
- **WHEN** every missing explorer source of the position failed to fetch less than a minute ago
- **THEN** the report is answered from cached data with `pending: false` and no fetch is queued for those sources

### Requirement: Lichess rate limiting
The system SHALL send Lichess explorer requests one at a time at least 300 ms apart (cloud evaluations through a
separate limiter with the same spacing), with a 20 second request timeout, and on HTTP 429 SHALL pause the limiter
for 60 seconds and retry up to 3 times.

#### Scenario: Rate limited
- **WHEN** Lichess answers 429
- **THEN** every request sharing the limiter waits a minute before the request is retried

#### Scenario: Token
- **WHEN** `LICHESS_TOKEN` is configured
- **THEN** explorer and cloud-eval requests carry it as a bearer token, otherwise no authorization header is sent

### Requirement: Explorer failure handling
The system MUST treat explorer failures (network error, non-success status) as missing data rather than errors, and
SHALL log a single warning per outage until the next successful request. After a failed fetch the system SHALL NOT
request the same resource from Lichess again for 1 minute.

#### Scenario: Offline
- **WHEN** Lichess is unreachable for several requests
- **THEN** each lookup yields no data and only one warning is logged

#### Scenario: Unauthorized
- **WHEN** Lichess answers 401
- **THEN** the lookup yields no data and the warning suggests checking `LICHESS_TOKEN`

#### Scenario: Back-off after a failure
- **WHEN** a lookup or background fetch of a resource fails and the same resource is looked up or prefetched again
  within a minute
- **THEN** it yields no data without a network request, and it is not pending

#### Scenario: Retry after the back-off
- **WHEN** a resource is looked up more than a minute after its fetch failed
- **THEN** it is requested from Lichess again

### Requirement: Explorer move normalisation
The system SHALL convert explorer moves to standard UCI (king-to-rook castling becomes the king moving two squares)
and SHALL drop explorer moves or top games whose move is illegal in the position.

#### Scenario: Castling notation
- **WHEN** the explorer returns castling as `e1h1`
- **THEN** the candidate move is `e1g1`

### Requirement: Candidate merge
The system SHALL build candidates as the union of band explorer moves, masters explorer moves and saved repertoire
moves at the position, each legal move appearing once.

#### Scenario: Candidate statistics
- **WHEN** a move appears in the band and masters explorer
- **THEN** `games` is its band game count, `moveProbability` its share of all band games at the position,
  `masterGames` its masters game count, `masterShare` its share of masters games, and `peer` its band results

#### Scenario: Saved move missing from the explorer
- **WHEN** a saved move was never played in the explorer
- **THEN** it is still a candidate with zero statistics and `inRepertoire: true`

#### Scenario: In repertoire flag
- **WHEN** a candidate's move is saved at the position
- **THEN** `inRepertoire` is true, otherwise false

#### Scenario: Shares without games
- **WHEN** the band (or masters) total at the position is zero
- **THEN** `moveProbability` (or `masterShare`) is 0

### Requirement: Peer score
The system SHALL compute a candidate's `peerScore` as the score (win 1, draw 0.5) of the side that plays the move over
its band games, leaving it undefined when the move has no band games.

#### Scenario: Black move
- **WHEN** Black's candidate has band results 30 white wins, 10 draws, 60 black wins
- **THEN** `peerScore` is 0.65

### Requirement: Candidate order
The system SHALL sort candidates by band `moveProbability` descending, then `masterShare` descending, then band
`games` descending.

#### Scenario: Masters-only moves
- **WHEN** two candidates were never played in the band
- **THEN** the one with the higher masters share is listed first, after every band-played move

### Requirement: Opening names
The system SHALL name the reported position after the deepest position along the line found in the bundled opening
book (Lichess chess-openings TSVs, matched by EPD, so transpositions are named), falling back to the opening name
given by the band explorer, then the masters explorer.

#### Scenario: Book name
- **WHEN** the line is 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5
- **THEN** `openingName` is "Italian Game: Giuoco Piano" and `eco` is "C50"

#### Scenario: Explorer fallback
- **WHEN** no position along the line is in the book and the explorer names the opening
- **THEN** the explorer's name is reported (with an empty ECO if the explorer gives none)

#### Scenario: Duplicate book entries
- **WHEN** several book lines reach the same position
- **THEN** the first one listed (files read in alphabetical order) names it

### Requirement: Candidate opening names
The system SHALL name each candidate after the opening book entry for the position it reaches, falling back to the
name the band or masters explorer gives the move.

#### Scenario: Explorer-only name
- **WHEN** the book has no entry for the position after `f4` and the band explorer names it "King's Gambit" (C30)
- **THEN** the candidate carries "King's Gambit" and "C30"

### Requirement: Saved moves
The system SHALL list the moves saved in the repertoire at the position with `uci`, `san`, `epdAfter`, `mine`,
`source`, `disabled` and the note attached to that move at that position, if any.

#### Scenario: Note on a saved move
- **WHEN** a note was saved for Nf3 at the position
- **THEN** that saved move carries the note text

### Requirement: Position incidence
The system SHALL report `incidence`, the probability of reaching the position within the repertoire as computed by
coverage analysis, when known.

#### Scenario: Initial position
- **WHEN** the initial position is reported
- **THEN** `incidence` is 1

### Requirement: Engine evaluations
The system SHALL report evaluations from White's point of view with exactly one of `cp` or `mate`, a `depth`, an
optional `bestUci` and a `source` of `cloud`, `local` or `browser`, cached per position without expiry.

#### Scenario: Cloud evaluation
- **WHEN** a position is evaluated and Lichess cloud-eval knows it
- **THEN** the evaluation of the first principal variation is cached with `source: cloud`

#### Scenario: Principal variation children
- **WHEN** a cloud evaluation with up to 5 principal variations is received
- **THEN** the position after each variation's first move is also cached at depth − 1, unless a deeper evaluation
  of it is already cached
- **AND** a mate score is decremented by one move when the mating side made that first move, and dropped when it
  becomes mate in 0

#### Scenario: Local engine fallback
- **WHEN** the cloud does not know the position and `STOCKFISH_PATH` is set
- **THEN** a local UCI engine evaluates it at depth 16 (30 s timeout, one at a time) with `source: local`

#### Scenario: Unknown position
- **WHEN** no evaluation can be obtained
- **THEN** the position is not asked again for 30 minutes

#### Scenario: Cloud unreachable
- **WHEN** the cloud is unreachable
- **THEN** the evaluation is undefined and a single warning is logged until the next success

### Requirement: Candidate evaluations
The system SHALL attach to each candidate the cached evaluation of the position after it, and SHALL queue background
evaluations for uncached candidates that are in the repertoire, have at least 200 band games, or have a band or
masters share of at least 1%, marking them `evaluationPending` while queued or in flight.

#### Scenario: Uncached saved move
- **WHEN** a saved candidate has no cached evaluation
- **THEN** its evaluation is queued and the candidate has `evaluationPending: true`

#### Scenario: Rare uncached move
- **WHEN** an uncached candidate is not saved, has fewer than 200 games and less than 1% band and masters share
- **THEN** no evaluation is queued for it

### Requirement: Position evaluation endpoint
The system SHALL expose `GET /api/positions/evaluation?line=<uci,...>` returning `{ evaluation, pending }` with the
cached evaluation of the reached position, or `evaluation: null` after queueing a background evaluation.

#### Scenario: Cached
- **WHEN** the position's evaluation is cached
- **THEN** the response is 200 with the evaluation and `pending: false`

#### Scenario: Missing
- **WHEN** it is not cached
- **THEN** the response is 200 with `evaluation: null`, the evaluation is queued and `pending` tells whether it is
  queued or in flight

#### Scenario: Illegal line
- **WHEN** the line is illegal
- **THEN** the response is 400 with `{ "error": "Illegal line" }`

### Requirement: Browser evaluation recording
The system SHALL expose `POST /api/positions/evaluation` with `{ epd, cp?, mate?, depth, bestUci? }` storing a
browser-computed evaluation (`source: browser`) for the normalised position unless a cached evaluation is at least as
deep, and answering 200 with the evaluation now cached. A given `bestUci` MUST be a legal move in the position and is
stored in standard UCI.

#### Scenario: Deeper browser evaluation
- **WHEN** the browser sends depth 40 and the cache holds depth 30
- **THEN** the browser evaluation replaces it and is returned

#### Scenario: Shallower browser evaluation
- **WHEN** the browser sends depth 12 and the cache holds depth 30
- **THEN** the cached evaluation is kept and returned

#### Scenario: Invalid body
- **WHEN** both or neither of `cp` and `mate` are given, or `depth` is outside 1..245, or `epd`/`bestUci` are malformed
- **THEN** the response is 400

#### Scenario: Illegal position
- **WHEN** the EPD is well-formed but not a legal position
- **THEN** the response is 400 with `{ "error": "Illegal position" }` and nothing is stored

#### Scenario: Illegal best move
- **WHEN** `bestUci` is well-formed but not a legal move in the position
- **THEN** the response is 400 with `{ "error": "Illegal move" }` and nothing is stored

#### Scenario: Castling best move
- **WHEN** `bestUci` is castling written king-to-rook (e.g. `e1h1`)
- **THEN** it is stored and returned in standard UCI (`e1g1`)

#### Scenario: Web client recording
- **WHEN** the in-browser engine reaches the recording depth at a position whose reported evaluation is shallower
- **THEN** the web app posts the evaluation once per position per session, ignoring failures

### Requirement: Evaluation badges
The system SHALL badge a candidate `mistake` when its evaluation is at least 150 centipawns worse (from the mover's
point of view) than the best evaluated candidate, `dubious` when at least 70 worse, with mate scores counted as
±(10000 − mate moves).

#### Scenario: Dubious and mistake
- **WHEN** White's best candidate is +40 and others are −30, −110 and −29
- **THEN** they are badged dubious, mistake and none respectively

#### Scenario: Missed mate
- **WHEN** one candidate mates in 2 and another is +900
- **THEN** the +900 candidate is a mistake

#### Scenario: Best move
- **WHEN** a candidate has the best evaluation
- **THEN** it never gets an evaluation badge

### Requirement: Hidden gem badge
The system SHALL badge a candidate `hidden-gem` when it has no evaluation badge, is played in less than 3% of band
games, has at least 200 band games, and its peer score is at least 0.03 above the peer score of the most popular
candidate; a candidate has at most one badge.

#### Scenario: Rare strong move
- **WHEN** the most popular move scores 0.52 and a move with 2% share and 2000 games scores 0.55
- **THEN** that move is a hidden gem

#### Scenario: Too few games
- **WHEN** a move with 2% share scores 0.70 over 150 games
- **THEN** it is not a hidden gem

#### Scenario: Dubious wins over gem
- **WHEN** a move qualifies as a hidden gem but is dubious by evaluation
- **THEN** it is badged dubious only

### Requirement: Report polling in the web app
The web app SHALL refetch a position report every 1.5 seconds while it is `pending`, `evaluationPending` or any
candidate is `evaluationPending`, for at most 40 refetches per position.

#### Scenario: Streaming report
- **WHEN** the report comes back pending
- **THEN** the builder refetches it every 1.5 s until nothing is pending or 40 refetches have happened

#### Scenario: Position evaluation still computing
- **WHEN** the report comes back with `pending: false` and `evaluationPending: true`
- **THEN** the builder keeps refetching it until the evaluation arrives or 40 refetches have happened

### Requirement: Pending position evaluation
The system SHALL queue a background evaluation of the reported position when the report has no evaluation for it,
and SHALL set `evaluationPending` to true while that evaluation is queued or in flight.

#### Scenario: Evaluation slower than the budget
- **WHEN** band and masters data are cached but the position's evaluation is not ready within the network budget
- **THEN** the report has no `evaluation`, `pending: false` and `evaluationPending: true`

#### Scenario: Evaluation cached
- **WHEN** the position's evaluation is cached
- **THEN** the report has that `evaluation` and `evaluationPending: false`

#### Scenario: Evaluation unknown
- **WHEN** no evaluation of the position can be obtained and none is queued or in flight
- **THEN** the report has no `evaluation` and `evaluationPending: false`
