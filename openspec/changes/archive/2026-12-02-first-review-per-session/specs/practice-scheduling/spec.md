# Spec Delta

## MODIFIED Requirements

### Requirement: Every correct answer is a review

The system SHALL apply a review to the card only for the first correct answer of a move within a session; later correct
answers of the same move in that session (retries, or later passes in complete-lines modes) SHALL be logged with their
outcome but SHALL NOT change the card.

#### Scenario: Failed card retried in the same session

- **WHEN** a new move is revealed and answered (Again) at 2026-11-30T18:00Z, then answered cleanly when re-asked later
  in the session
- **THEN** its card has 1 repetition and stays due 2026-12-01T18:00Z, and both answers are logged (`revealed`, then
  `correct`)

#### Scenario: Mistake then clean retry

- **WHEN** a new move is answered after one wrong attempt (Hard) at 2026-11-30T18:00Z, then answered cleanly when
  re-asked later in the session
- **THEN** its card has 1 repetition and stays due 2026-12-02T18:00Z

#### Scenario: Next session reviews again

- **WHEN** a move graded in one session is answered correctly in a later session
- **THEN** that answer is applied as a review to its card
