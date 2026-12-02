# Spec Delta

## MODIFIED Requirements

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
