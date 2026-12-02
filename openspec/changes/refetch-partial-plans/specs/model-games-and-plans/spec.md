## MODIFIED Requirements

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
