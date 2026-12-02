## MODIFIED Requirements

### Requirement: Notes merged on import
The system SHALL create a note when the move has none, SHALL append an imported comment on a new line to an existing note unless the existing note already holds that comment as whole lines (the comment's lines appear as consecutive complete lines of the note), SHALL merge comments for the same move from several games the same way, and SHALL cap notes at 4000 characters; notes are written even for moves that already existed.

#### Scenario: Different existing note
- **WHEN** e4 has the note `King pawn` and the PGN comments it `Best by test`
- **THEN** the note becomes `King pawn\nBest by test`

#### Scenario: Same existing note
- **WHEN** Nf3 has the note `Develop` and the PGN comments it `Develop`
- **THEN** the note is unchanged

#### Scenario: Comment already a line of the note
- **WHEN** e4 has the note `King pawn\nBest by test` and the PGN comments it `Best by test`
- **THEN** the note is unchanged

#### Scenario: Comment only part of a line
- **WHEN** Nf3 has the note `Avoid e4 here` and the PGN comments it `e4`
- **THEN** the note becomes `Avoid e4 here\ne4`
