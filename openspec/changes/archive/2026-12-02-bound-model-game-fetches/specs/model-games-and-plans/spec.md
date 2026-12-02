## MODIFIED Requirements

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
