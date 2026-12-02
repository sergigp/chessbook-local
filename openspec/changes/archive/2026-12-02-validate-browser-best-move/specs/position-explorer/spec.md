## MODIFIED Requirements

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
