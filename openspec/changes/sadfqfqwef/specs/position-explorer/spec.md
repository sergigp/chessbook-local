## ADDED Requirements

### Requirement: Line end in the position report
The position report SHALL include `lineEnd` when the reported position, or any position before it on `line` (the
initial position included), has a stored engine evaluation giving the repertoire side at least the `winningThreshold`
setting (centipawns ≥ threshold × 100 from that side's point of view; a mate for that side always counts, a mate
against it never does). `lineEnd` describes the first such position on the line: `ply` (number of moves from the
initial position to it), `evaluation` (its stored evaluation, White's point of view) and, only when it is the
reported position itself, `assessment`. Without such a position `lineEnd` is absent. Only stored evaluations are used
for the positions before the reported one; the reported position's own evaluation is the one the report carries.

#### Scenario: At the winning position
- **WHEN** a white repertoire's report is requested for a line whose final position has a stored evaluation of +1.8
  and the winning threshold is 1.5
- **THEN** the report has `lineEnd` with `ply` equal to the line's length, that evaluation and an `assessment`

#### Scenario: After the winning position
- **WHEN** the report is requested for a line one move longer
- **THEN** `lineEnd` has the same `ply` and evaluation and no `assessment`

#### Scenario: Not winning
- **WHEN** no position on the line has a stored evaluation of at least +1.5 for the repertoire side
- **THEN** the report has no `lineEnd`

### Requirement: Position assessment
The `assessment` of a position SHALL describe it from the repertoire side's point of view as `material` (one
sentence) and, for `mine` and `theirs`, `strengths` and `weaknesses` (lists of short sentences), by these rules, with
pawn 1, knight 3, bishop 3, rook 5 and queen 9 points:
- material: "Material is level", "You are up N point(s) of material" or "You are down N point(s) of material";
- strengths: "Passed pawn on <square>" for each pawn with no enemy pawn ahead of it on its own or an adjacent file;
- weaknesses, in this order: "King still in the centre" (king on its d- or e-file home square, no castling right left,
  the other side still has a queen); "Few pawns shielding the king" (king on the a-, b-, c-, f-, g- or h-file with
  fewer than two own pawns on its own and the adjacent files in the two ranks in front of it); "Behind in development
  (N minor pieces at home)" (N own knights and bishops still on their starting squares, at least two more than the
  other side); "Doubled pawns on the <file>-file" per file with two or more own pawns; "Isolated pawn on <square>" per
  pawn with no own pawn on an adjacent file; "Backward pawn on <square>" per pawn that is not isolated, has every own
  pawn on the adjacent files further advanced, and whose square in front is attacked by an enemy pawn.
Squares and files are listed from the a-file to the h-file, then from the side's own back rank forwards.

#### Scenario: Isolated queen's pawn
- **WHEN** White has an isolated pawn on d4 and Black has no pawn weakness
- **THEN** `theirs.weaknesses` of a black repertoire contains "Isolated pawn on d4" and `mine.weaknesses` is empty

#### Scenario: Material up
- **WHEN** the repertoire side has an extra knight
- **THEN** `material` is "You are up 3 points of material"
