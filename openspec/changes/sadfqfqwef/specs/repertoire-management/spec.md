## MODIFIED Requirements

### Requirement: Coverage memoisation
The system SHALL cache a complete analysis per repertoire keyed by a version derived from the stored moves (position, move, own/opponent flag, disabled flag), the effective threshold, the rating band and the winning threshold, and reuse it while that version is unchanged, without consulting the explorer. A cached analysis SHALL be recomputed when an engine evaluation has since been stored for a position it walked without one, or when the stored evaluation of a position it walked has since been replaced so that the position now ends its line where it did not, or no longer does where it did.

#### Scenario: Reuse
- **WHEN** summaries are computed once with explorer data and then again with an empty explorer cache and no change to the repertoire
- **THEN** the second call returns the same coverage

#### Scenario: Invalidation
- **WHEN** a move is added, removed, enabled/disabled, or the threshold, rating band or winning threshold changes
- **THEN** the analysis is recomputed

#### Scenario: Evaluation arrives
- **WHEN** a gap position had no engine evaluation when the analysis was cached and a winning evaluation for it is stored afterwards
- **THEN** the next analysis no longer lists that gap

#### Scenario: Evaluation replaced with a winning one
- **WHEN** a gap position had a stored evaluation below the winning threshold when the analysis was cached and `POST /api/positions/evaluation` then stores a winning evaluation for it
- **THEN** the next `GET /api/repertoires/:id/gaps` no longer lists that gap

#### Scenario: Evaluation replaced with a non-winning one
- **WHEN** a needed own-turn position without an own move ended its line when the analysis was cached and its stored evaluation is then replaced by one below the winning threshold
- **THEN** the next analysis lists that position as a gap again

## ADDED Requirements

### Requirement: Winning positions end a line
The system SHALL treat a position walked by the coverage analysis as the end of its line when its stored engine evaluation gives the repertoire side at least the winning threshold (centipawns ≥ threshold × 100 from that side's point of view; a mate for that side always counts, a mate against it never does). At such a position and every position walked after it: no gap is recorded, and the position counts as fully covered (coverage 1) in the coverage formula; incidence is still recorded for stored moves after it, and opponent replies after it are walked only when stored. Only stored evaluations are used: a position without one is analysed as before, and its evaluation is queued for background computation; while such an evaluation is being computed the overview reports `updating: true`.

#### Scenario: Winning gap
- **WHEN** the 1.e4 e5 repertoire is analysed and the position after 1.e4 c5 has a stored evaluation of +2.0 for White with winning threshold 1.5
- **THEN** `GET /api/repertoires/:id/gaps` does not list the position after 1.e4 c5 and lists the position after 1.e4 e6 first

#### Scenario: Below the threshold
- **WHEN** the position after 1.e4 c5 has a stored evaluation of +1.4 for White with winning threshold 1.5
- **THEN** it is still listed as a gap

#### Scenario: Winning for the other side
- **WHEN** a black repertoire's gap position has a stored evaluation of +2.0 for White
- **THEN** it is still listed as a gap

#### Scenario: Unknown evaluation
- **WHEN** a gap position has no stored evaluation
- **THEN** it is listed as a gap and its evaluation is queued for background computation

#### Scenario: Coverage of a winning position
- **WHEN** an opponent reply leads to a needed own-turn position without an own move whose evaluation is winning for me
- **THEN** that reply counts as fully covered, as if it were answered
