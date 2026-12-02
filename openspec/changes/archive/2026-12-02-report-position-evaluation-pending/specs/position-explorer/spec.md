# Spec Delta

## MODIFIED Requirements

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

### Requirement: Report polling in the web app

The web app SHALL refetch a position report every 1.5 seconds while it is `pending`, `evaluationPending` or any
candidate is `evaluationPending`, for at most 40 refetches per position.

#### Scenario: Streaming report

- **WHEN** the report comes back pending
- **THEN** the builder refetches it every 1.5 s until nothing is pending or 40 refetches have happened

#### Scenario: Position evaluation still computing

- **WHEN** the report comes back with `pending: false` and `evaluationPending: true`
- **THEN** the builder keeps refetching it until the evaluation arrives or 40 refetches have happened

## ADDED Requirements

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
