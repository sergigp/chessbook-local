# Spec Delta

## MODIFIED Requirements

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
