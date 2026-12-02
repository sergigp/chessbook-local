# board Specification

## Purpose
The interactive chessboard used by every board screen: legal-move dragging and clicking, promotion choice, arrows
and highlights, wrong-move rejection, move sounds, step-by-step line animation, keyboard navigation through a line,
the numbered move list, the screen layout around the board, and live in-browser Stockfish analysis with an
evaluation bar.

## Requirements

### Requirement: Position display
The system SHALL display the position given as an EPD or a full FEN, in White or Black orientation (default White),
with coordinates shown by default, the king highlighted when in check and the last move's squares highlighted when
one is given.

#### Scenario: Check highlight
- **WHEN** the shown position has the side to move in check
- **THEN** that king's square is highlighted

#### Scenario: Black orientation
- **WHEN** orientation is Black
- **THEN** Black's pieces are at the bottom

### Requirement: Legal moves only
The system SHALL let the user move pieces only of the movable colour (default: the side to move), only when that
colour is to move, and only to legal destination squares (shown as dots), by dragging or by clicking the piece then
the target; a colour of `none` locks the board. Premoves are disabled.

#### Scenario: Wrong side
- **WHEN** White is to move and the movable colour is Black
- **THEN** no piece can be moved

#### Scenario: Illegal target
- **WHEN** the user drops a piece on a square it cannot legally reach
- **THEN** the piece returns and no move is reported

### Requirement: Moves reported as standard UCI
The system SHALL report each legal board move as standard UCI, with castling as the king's two-square move
(`e1g1`) whether the user drags the king two squares or onto its own rook, and promotions with the piece letter
(`e7e8q`).

#### Scenario: King onto rook
- **WHEN** the user drags the White king from e1 onto the h1 rook with castling available
- **THEN** the move reported is `e1g1`

### Requirement: Controlled position
The system SHALL keep a dropped piece where it was dropped until the caller either advances the shown position or
rejects the move; the board only re-syncs its pieces when the given position changes.

#### Scenario: Caller accepts
- **WHEN** the user plays e2e4 and the caller passes the position after e4
- **THEN** the board shows that position with Black to move

### Requirement: Promotion picker
The system SHALL, when a pawn is moved to the last rank, lock the board and show the four pieces queen, knight,
rook, bishop in the side's colour stacked from the promotion square towards the centre; choosing one reports the
promotion move, clicking outside cancels and restores the position.

#### Scenario: Under-promotion
- **WHEN** the user moves a pawn from a7 to a8 and picks the knight
- **THEN** `a7a8n` is reported

#### Scenario: Cancel
- **WHEN** the picker is open and the user clicks outside it
- **THEN** no move is reported and the pawn returns to a7

### Requirement: Arrows and circles
The system SHALL draw caller-provided arrows in green, amber, red or blue, and a circle when an arrow starts and
ends on the same square, redrawing them when the board is resized; the user cannot draw their own shapes and the
context menu is disabled on the board.

#### Scenario: Engine arrow
- **WHEN** an arrow from g1 to f3 in blue is given
- **THEN** a blue arrow g1→f3 is drawn

### Requirement: Piece animation speed
The system SHALL animate piece moves according to the animation setting: off (no animation), fast 120 ms, normal
220 ms, slow 380 ms.

#### Scenario: Slow
- **WHEN** animation is `slow`
- **THEN** each piece move takes 380 ms

### Requirement: Wrong-move rejection
The system SHALL, when given a rejected move, show that move on the board, mark its two squares red, lock the
board, and after 500 ms take it back to the given position, restore interactivity and notify the caller; giving
the same move with a new key replays the rejection.

#### Scenario: Rejected move
- **WHEN** the caller rejects h2h4
- **THEN** the pawn appears on h4 with h2 and h4 flashed red, and 500 ms later it is back on h2

#### Scenario: Cancelled rejection
- **WHEN** the rejection is cancelled before 500 ms elapse
- **THEN** the take-back step is skipped

### Requirement: Move sounds
The system SHALL, when the shown position advances by exactly the given last move and board sounds are enabled,
play a sound by move kind: check (any move giving check), castle, capture, or a plain move; no sound plays when the
position jumps by anything other than the last move.

#### Scenario: Capture
- **WHEN** the position advances by exd5 capturing a pawn
- **THEN** the capture sound plays

#### Scenario: Jump back
- **WHEN** the user jumps from ply 6 to ply 2
- **THEN** no move sound plays

### Requirement: Sound set and fallback
The system SHALL provide move, capture, castle, check, correct, wrong and session-complete sounds; piece sounds use
`/sounds/move.mp3`, `/sounds/capture.mp3` and `/sounds/castle.mp3` when those files load and synthesized sounds
otherwise; all sounds are silent when sound is disabled or audio is unavailable, and playing a sound never fails.

#### Scenario: No sample files
- **WHEN** the sample files are missing
- **THEN** synthesized move, capture and castle sounds play instead

### Requirement: Stepped line animation
The system SHALL, when a displayed line is extended by several moves, show the first new move at once and each
further move every 280 ms so each move animates and sounds; any other change (going back, switching branch) is
shown immediately.

#### Scenario: Reply plus next move
- **WHEN** the line grows from 2 to 4 moves
- **THEN** move 3 appears at once and move 4 appears 280 ms later

### Requirement: Keyboard navigation
The system SHALL step through the shown line with ← (one ply back, not below 0), → (one ply forward, not past the
end), Home (start) and End (last ply), ignoring keys while typing in an input, textarea, select or editable field,
when a modifier key is held, when the event was already handled, or when navigation is disabled.

#### Scenario: Step and jump
- **WHEN** the line has 4 plies, ply 2 is shown and the user presses ←, ←, ←, End
- **THEN** plies 1, 0, 0 (no change) and 4 are shown in turn

#### Scenario: Typing
- **WHEN** focus is in a text input and the user presses ←
- **THEN** the board does not move

### Requirement: Move list
The system SHALL show the line as numbered rows (`1. e4 e5 2. Nf3`), starting a row with "…" when the line starts
with Black to move, highlighting the move on the board, optionally showing the ECO code and opening name above, an
`＿` placeholder for the move being asked, and "Starting position" when there are no moves and no placeholder;
clicking a move jumps to it when the list is interactive.

#### Scenario: Placeholder
- **WHEN** the moves are e4 e5 Nf3 with a placeholder
- **THEN** the list reads `1. e4 e5 2. Nf3 ＿`

#### Scenario: Jump by click
- **WHEN** the user clicks "e5"
- **THEN** ply 2 is selected

### Requirement: Board screen layout
The system SHALL lay out board screens with the board column (optional evaluation bar on its left, content under the
board) beside a scrollable side panel with a back control, title, subtitle, actions, optional mode banner
("Building" or "Practicing" with a hint) and a sticky footer; below 900 px wide the columns stack.

#### Scenario: Practice banner
- **WHEN** a practice screen shows its mode banner
- **THEN** it reads "Practicing" with the given hint

### Requirement: Local engine analysis
The system SHALL analyse the shown position in the browser with Stockfish 19 lite (single-threaded WebAssembly
worker shared by the whole app, one search at a time) to depth 18 by default, streaming depth, score from White's
point of view, principal variation and best move; a new position stops the running search and starts the new one
after the engine confirms the stop; cancelled searches report nothing more.

#### Scenario: Black to move
- **WHEN** Black is to move and the engine reports `score cp -30`
- **THEN** the evaluation is +0.30 for White

#### Scenario: Position change mid-search
- **WHEN** the user moves while depth 12 is being searched
- **THEN** the old search is stopped and analysis of the new position starts after its `bestmove`

#### Scenario: Engine unavailable
- **WHEN** the browser lacks Web Workers or WebAssembly
- **THEN** analysis reports itself unavailable and no search is started

### Requirement: Engine output parsing
The system SHALL use only main-line exact scores from the engine, ignoring lower/upper bound scores, secondary
lines and lines without a score, and SHALL treat `bestmove (none)` as no best move.

#### Scenario: Bound score
- **WHEN** the engine prints `info depth 10 score cp 40 lowerbound`
- **THEN** that line is ignored

### Requirement: Score formatting
The system SHALL format scores as signed pawns with two decimals (`+0.34`, `-1.20`, `0.00`), one decimal from 10
pawns (`+12.3`), mates as `M3` / `-M2`, and `–` when unknown.

#### Scenario: Large advantage
- **WHEN** the score is 1234 centipawns
- **THEN** it is shown as `+12.3`

### Requirement: Evaluation bar
The system SHALL show a vertical bar whose White share follows the winning-chances curve 1/(1+e^(−0.00368208·cp))
(half when unknown, full or empty for mates, including mate 0 for the side mated), oriented with the board, with
the unsigned score label at the winning side's end, dimmed while the engine is still searching, and a tooltip with
score and depth ("Evaluating…" when unknown).

#### Scenario: Equal
- **WHEN** the score is 0 cp
- **THEN** the bar is half white

#### Scenario: Black mates
- **WHEN** the score is mate −2
- **THEN** the bar is fully black and labelled `M2` at Black's end

### Requirement: Board demo screen
The system SHALL provide `/dev/board` showing the board and UI kit: free play with branching, a drill of White's
Italian Game moves with wrong moves rejected and counted, a promotion test position, engine and arrow toggles, a
sound toggle, flip, sample candidate move rows, dialogs, toasts and empty states.

#### Scenario: Drill wrong move
- **WHEN** in drill mode the user plays d2d4 instead of e2e4
- **THEN** the move is rejected, the wrong counter increases and the wrong sound plays
