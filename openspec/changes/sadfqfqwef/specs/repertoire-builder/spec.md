## MODIFIED Requirements

### Requirement: Autofill expansion
The system SHALL save the moves leading to the gap that are not yet stored, the chosen move, and every opponent reply whose incidence (gap incidence × reply share) is at least the threshold, all with source `autofill`, then recurse into the positions those replies reach until replies fall below the threshold, a position already has an enabled own move, a position ends the line (its stored engine evaluation gives me at least the winning threshold), or the line reaches 24 plies. When the chosen move reaches a position that ends the line, no reply after it is saved; when a saved reply reaches such a position, no move is chosen there.

#### Scenario: Fill one gap
- **WHEN** a white repertoire with 1.e4 and threshold 0.05 is autofilled at the gap after 1.e4 e5
- **THEN** 1…e5, 2.Bc4, and the needed replies 2…Nf6 and 2…Nc6 are saved (`added: 4`, `remaining: false`)

#### Scenario: Stop at a winning move
- **WHEN** the same gap is autofilled and the position after 2.Bc4 has a stored evaluation of +2.0 for White with winning threshold 1.5
- **THEN** only 1…e5 and 2.Bc4 are saved (`added: 2`, `remaining: false`)

### Requirement: Opponent-turn panel
The web builder SHALL, on the opponent's turn, title the panel "Which first move do you want to prepare against?" or "What will your opponent play after <move>?" and list replies by share, labelled Prepared when an enabled own answer is saved after it; otherwise, when the line has ended at this position or before it, Optional; otherwise Needs a move when incidence × share ≥ threshold (or unknown), else Rare.

#### Scenario: Rare reply
- **WHEN** an unanswered reply's incidence × share is below the threshold
- **THEN** it is labelled Rare

#### Scenario: Reply after the line ended
- **WHEN** the line has ended at this position and a likely reply is unanswered
- **THEN** it is labelled Optional, not Needs a move

### Requirement: Automatic opponent reply
The web builder SHALL, after saving or continuing an own move, auto-play the most likely opponent reply still needing an answer (else the most likely reply) after 300 ms, highlighting it with an amber arrow and "Playing the most likely reply…". When the line has ended at the position reached, no reply is auto-played.

#### Scenario: Prepared replies skipped
- **WHEN** the most likely reply is already prepared and the second is a gap
- **THEN** the second reply is auto-played

#### Scenario: Line ended by my move
- **WHEN** I save a move that reaches a position winning for me by at least the winning threshold
- **THEN** the builder stays on that position and shows the line-end callout instead of playing a reply

### Requirement: Gap callout and biggest gap
The web builder SHALL, on my turn with no enabled own move, show "This position is a gap" with an "Autofill this gap" button when the position is needed, or "No move saved here" (optional) when it is rare; when the line has ended at this position or before it, neither is shown. Outside the biggest gap it SHALL offer "Go to your biggest gap" with its incidence.

#### Scenario: Rare position
- **WHEN** the position's incidence is below the threshold and no own move is saved
- **THEN** "No move saved here" is shown without an autofill button

#### Scenario: Winning position
- **WHEN** the position is needed, no own move is saved and its evaluation is winning for me
- **THEN** no gap callout and no autofill button are shown; the line-end callout is shown instead

## ADDED Requirements

### Requirement: Line-end callout
The web builder SHALL, at the position where the line ends (the first position of the line whose evaluation gives me at least the winning threshold), on either turn, show a callout titled "You're winning (<eval>): this line can end here", the evaluation from my point of view with one decimal (`+1.8`, or `#3` for a mate), containing: "Engine's best move: <SAN>" when the evaluation has a best move; the material sentence; the typical plans from master games for my side (or the existing "No typical plans" message); and the lists "Your strengths", "Your weaknesses", "Their strengths" and "Their weaknesses" from the position assessment, each omitted when empty. At a position after the one where the line ended it SHALL instead show "This line ended after <move> (<eval>). Moves from here are optional." Moves can still be chosen and saved everywhere.

#### Scenario: At the winning position
- **WHEN** I open the builder at a position whose evaluation is +1.8 for me with winning threshold 1.5
- **THEN** the callout "You're winning (+1.8): this line can end here" is shown with the best move, material, plans and assessment lists

#### Scenario: After the winning position
- **WHEN** I continue one move past that position
- **THEN** the note "This line ended after <move> (+1.8). Moves from here are optional." is shown and no gap callout

#### Scenario: Below the threshold
- **WHEN** the position's evaluation is +1.2 for me with winning threshold 1.5
- **THEN** no line-end callout is shown and the panel behaves as before
