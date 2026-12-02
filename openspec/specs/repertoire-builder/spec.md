# repertoire-builder Specification

## Purpose
The repertoire builder is where moves are added to and removed from a repertoire. It covers the move-editing API (adding lines, removing moves with their orphaned continuations, disabling moves, notes), bulk operations (autofill of gaps, removing autofilled moves, trimming rare lines) and the web builder screen: board navigation, candidate and reply lists, automatic opponent replies, the replace-or-alternative confirmation and the autofill dialog.

## Requirements

### Requirement: Stored move shape
The system SHALL store each repertoire move as an edge identified by the repertoire, the normalised position it is played from and its UCI move (unique per repertoire), with SAN, the position after it, `mine` (true when played by the repertoire's side), `source` (`manual`, `autofill` or `import`), `disabled` and a creation time.

#### Scenario: Opponent move
- **WHEN** a black reply is saved in a white repertoire
- **THEN** it is stored with `mine: false`

### Requirement: Add line endpoint
The system SHALL expose `POST /api/repertoires/:id/moves` with `{ line }` (UCI moves from the start position), play the line, and save every ply not yet stored as a `manual` move, answering 200 with `{ added, removed: 0 }`. A new own move at a position that already has one is saved as an alternative.

#### Scenario: Extend a line
- **WHEN** the repertoire holds 1.e4 e5 and the line e2e4,e7e5,g1f3 is posted
- **THEN** only 2.Nf3 is added and the response is `{ "added": 1, "removed": 0 }`

#### Scenario: Alternative own move
- **WHEN** a black repertoire holds 1.e4 e5 and the line e2e4,c7c5 is posted
- **THEN** 1…c5 is added beside 1…e5

#### Scenario: Illegal line
- **WHEN** the line contains an illegal move (e.g. e2e4,e2e4)
- **THEN** the response is 400 with `{ "error": "Illegal line e2e4 e2e4" }` and nothing is saved

#### Scenario: Malformed move
- **WHEN** a line element is not UCI (e.g. "castle")
- **THEN** the response is 400

#### Scenario: Unknown repertoire
- **WHEN** the repertoire does not exist
- **THEN** the response is 404

### Requirement: Remove move endpoint
The system SHALL expose `DELETE /api/repertoires/:id/moves` with `{ epd, uci }`, removing that move plus every stored move no longer reachable from the start position through stored moves (disabled ones included), answering 200 with `{ added: 0, removed }`. Moves still reachable by transposition are kept, and practice cards of removed moves are deleted. When exactly one move was removed the response also carries an `undoToken` that restores it through the restore endpoint for at least 10 minutes (until the server restarts).

#### Scenario: Remove with continuation
- **WHEN** 2.Nf3 is removed from 1.e4 e5 2.Nf3 Nc6 while 1.e4 c5 2.Nf3 is also stored
- **THEN** 2.Nf3 and 2…Nc6 are removed (`removed: 2`) and the 1.e4 c5 2.Nf3 line stays, with no `undoToken`

#### Scenario: Remove a single move
- **WHEN** the last move of a line is removed
- **THEN** the response is `{ added: 0, removed: 1, undoToken }`

#### Scenario: Move not in repertoire
- **WHEN** the move is not stored
- **THEN** the response is 404 with `{ "error": "Move <uci> not in repertoire" }`

### Requirement: Restore removed move endpoint
The system SHALL expose `POST /api/repertoires/:id/moves/restore` with `{ token }`, putting back the move removed with that undo token exactly as it was (same source, disabled flag and creation time, its practice card, review history and note) and answering 200 with `{ added: 1, removed: 0 }`. A token is used at most once. It SHALL answer 409 with `{ error }` when the token is unknown, expired, already used or belongs to another repertoire, when the move was saved again meanwhile, or when the position it is played from is no longer reachable; 404 when the repertoire does not exist.

#### Scenario: Restore an autofilled disabled move
- **WHEN** a disabled autofilled move with a reviewed practice card and a note is removed and its undo token is posted to the restore endpoint
- **THEN** the response is `{ added: 1, removed: 0 }` and the move is stored again as autofilled and disabled, with the same card, review history and note

#### Scenario: Token used twice
- **WHEN** the same undo token is posted twice
- **THEN** the second response is 409

#### Scenario: Move saved again
- **WHEN** the removed move was saved again before the restore
- **THEN** the response is 409 and the stored move is unchanged

### Requirement: Disable move endpoint
The system SHALL expose `PATCH /api/repertoires/:id/moves` with `{ epd, uci, disabled }`, setting the flag and answering 200 with the updated move. Disabled own moves stay stored but are treated as absent for coverage, gaps, mastery and due counts.

#### Scenario: Disable
- **WHEN** 1.e4 is disabled
- **THEN** the response is the move with `disabled: true` and the starting position becomes a gap

#### Scenario: Move not in repertoire
- **WHEN** the move is not stored
- **THEN** the response is 404

### Requirement: Notes endpoint
The system SHALL expose `PUT /api/repertoires/:id/notes` with `{ epd, uci, text }` (text up to 4000 characters), upserting the note of a stored move and answering 204; an empty or whitespace-only text deletes the note.

#### Scenario: Save then delete
- **WHEN** "Best by test" is saved on 1.e4 and then an empty text is saved
- **THEN** both responses are 204 and the note no longer exists

#### Scenario: Move not in repertoire
- **WHEN** the move is not stored
- **THEN** the response is 404

### Requirement: Autofill endpoint
The system SHALL expose `POST /api/repertoires/:id/autofill` with `weights` (`effectiveness`, `soundness`, `learnability`, integers 0-6 summing to exactly 6), optional `gapEpd` and optional `maxLookups` (1-1000, default 40), answering 200 with `{ added, removed: 0, remaining }`.

#### Scenario: Invalid weights
- **WHEN** the weights are 3/3/3
- **THEN** the response is 400

#### Scenario: Unknown repertoire
- **WHEN** the repertoire does not exist
- **THEN** the response is 404

### Requirement: Autofill move choice
The system SHALL, at an own-turn gap, choose among band explorer moves not already stored there that have at least 50 games and do not lose 150 cp or more, scoring each by the weighted sum of min-max normalised effectiveness (peer score), soundness (negative eval loss) and learnability (band popularity + masters share), with unknown values scored 0.5 and ties going to the more played move. When no candidate qualifies, nothing is saved at that gap.

#### Scenario: Most effective move
- **WHEN** autofill runs with weights 6/0/0 at the gap after 1.e4 e5
- **THEN** the move with the best peer score (3.Bc4 in the fixture) is saved

#### Scenario: Blunder excluded
- **WHEN** the most effective candidate loses 160 cp
- **THEN** the next best candidate is saved instead

### Requirement: Autofill expansion
The system SHALL save the moves leading to the gap that are not yet stored, the chosen move, and every opponent reply whose incidence (gap incidence × reply share) is at least the threshold, all with source `autofill`, then recurse into the positions those replies reach until replies fall below the threshold, a position already has an enabled own move, or the line reaches 24 plies.

#### Scenario: Fill one gap
- **WHEN** a white repertoire with 1.e4 and threshold 0.05 is autofilled at the gap after 1.e4 e5
- **THEN** 1…e5, 2.Bc4, and the needed replies 2…Nf6 and 2…Nc6 are saved (`added: 4`, `remaining: false`)

### Requirement: Autofill scope
The system SHALL fill only the gap at `gapEpd` when given, otherwise every gap biggest first (re-analysing after each, at most 200 gaps per call). When `gapEpd` is not a current gap but is a position of the repertoire, it SHALL fill the gaps whose line passes through it; when it is not in the repertoire it SHALL answer 404.

#### Scenario: Resume below an answered gap
- **WHEN** autofill is requested for the position after 1.e4 e5 that already has 2.Bc4
- **THEN** the needed replies after 2.Bc4 are filled (`added: 2`)

#### Scenario: Position outside the repertoire
- **WHEN** `gapEpd` is the position after 1.d4 d5 in a 1.e4 repertoire
- **THEN** the response is 404

### Requirement: Autofill lookup budget
The system SHALL use cached explorer data freely but make at most `maxLookups` band explorer network requests per call; once exceeded, further lookups count as unavailable, the call stops filling and answers `remaining: true` so the client calls again.

#### Scenario: Budget runs out
- **WHEN** every-gap autofill runs with `maxLookups: 1`
- **THEN** exactly one network request is made, the moves it allowed are saved and the response has `remaining: true`

### Requirement: Remove autofilled moves endpoint
The system SHALL expose `DELETE /api/repertoires/:id/autofill`, removing every move with source `autofill` and every move left unreachable from the start (including manual ones), answering 200 with `{ added: 0, removed }`.

#### Scenario: Orphaned manual move
- **WHEN** an autofilled 2.Nf3 is followed by a manual 2…Nc6
- **THEN** both are removed (`removed: 2`) and the manual 1.e4 e5 stays

### Requirement: Trim endpoint
The system SHALL expose `POST /api/repertoires/:id/trim` with `{ dryRun }`, selecting every subtree rooted at a non-manual move whose incidence is below half the effective threshold and whose every move is also non-manual and below half the threshold, plus moves left unreachable; moves with unknown incidence are kept. A dry run only counts them; otherwise they are deleted. It SHALL answer 200 with `{ added: 0, removed }`.

#### Scenario: Dry run
- **WHEN** a dry run finds 2 trimmable moves
- **THEN** the response is `{ "added": 0, "removed": 2 }` and nothing is deleted

#### Scenario: Trim
- **WHEN** `dryRun` is false
- **THEN** the same moves are deleted and manual moves are kept

### Requirement: Builder URL and position
The web builder SHALL live at `/repertoires/:id/build?line=<uci,uci,…>`, showing the position reached by the line; a missing, malformed or illegal line shows the start position. Navigating replaces the history entry, and Escape (outside text inputs) returns to the repertoire overview.

#### Scenario: Illegal line param
- **WHEN** the URL has `?line=e2e4,e2e4`
- **THEN** the builder shows the start position

### Requirement: Builder mode banner
The web builder SHALL show a "Build" mode banner reading "Moves you choose are saved to your repertoire." with a "Practice it" link to practise the repertoire (omitted in onboarding).

#### Scenario: Banner
- **WHEN** the builder opens for a repertoire
- **THEN** the build banner and the practice link are shown

### Requirement: Own-turn panel
The web builder SHALL, on my turn, title the panel "Choose your first move" or "Choose a response to <move>", list my saved moves, and list candidate moves excluding saved ones (first 6, then "Show N more"), with an optional stats view (Masters %, eval, peer results) remembered across visits.

#### Scenario: Saved moves excluded
- **WHEN** 1.e4 is saved at the start
- **THEN** it appears under "Your move" and not among the candidates

### Requirement: Opponent-turn panel
The web builder SHALL, on the opponent's turn, title the panel "Which first move do you want to prepare against?" or "What will your opponent play after <move>?" and list replies by share, labelled Prepared when an enabled own answer is saved after it, Needs a move when incidence × share ≥ threshold (or unknown), else Rare.

#### Scenario: Rare reply
- **WHEN** an unanswered reply's incidence × share is below the threshold
- **THEN** it is labelled Rare

### Requirement: Saving an own move
The web builder SHALL, when I choose or play a move on my turn where no own move is saved, save the whole line from the start (opponent replies on it included), show it as saved immediately, navigate to it and auto-play an opponent reply; choosing an already-saved move only navigates. A failed save shows "Could not save the move: <reason>".

#### Scenario: Save and continue
- **WHEN** I play 1.e4 at the start of an empty white repertoire
- **THEN** the line e2e4 is saved and the most likely reply still needing an answer is played after 300 ms

#### Scenario: Opponent move on the board
- **WHEN** I play a move on the opponent's turn
- **THEN** the builder only navigates; nothing is saved until my next own move

### Requirement: Automatic opponent reply
The web builder SHALL, after saving or continuing an own move, auto-play the most likely opponent reply still needing an answer (else the most likely reply) after 300 ms, highlighting it with an amber arrow and "Playing the most likely reply…".

#### Scenario: Prepared replies skipped
- **WHEN** the most likely reply is already prepared and the second is a gap
- **THEN** the second reply is auto-played

### Requirement: Replace or add alternative confirmation
The web builder SHALL, when I choose a new own move where own moves are already saved, ask "Replace your move with <move>?" listing each saved move with its main continuation (up to 10 plies) and how many saved moves would be removed; "Replace" removes the old move and its orphaned continuation then saves the new move (toast "Replaced X with Y"), "Keep both" saves it as an alternative, Cancel does nothing.

#### Scenario: Replace
- **WHEN** 3.Bc4 is saved and I choose 3.Bb5 and click "Replace 3.Bc4"
- **THEN** 3.Bc4 and the moves after it are removed and 3.Bb5 is saved

#### Scenario: Keep both
- **WHEN** I click "Keep both (add alternative)"
- **THEN** 3.Bb5 is saved beside 3.Bc4

### Requirement: Saved move actions
The web builder SHALL let me continue down, remove, disable/enable and annotate each saved own move. Removing shows "Removed X" (with Undo restoring it when only that move was removed) or "Removed X and N moves after it". Notes are edited inline (up to 4000 characters, Ctrl/Cmd+Enter saves, blank text removes the note).

#### Scenario: Undo a single removal
- **WHEN** I remove a move with nothing after it and click Undo
- **THEN** the move is restored exactly as it was (source, disabled flag, practice card, review history and note)

### Requirement: Builder navigation
The web builder SHALL keep a trail of the moves I stepped back from: previous/next toolbar buttons and ←/→/Home/End keys move along the trail, the move list jumps to any ply, and stepping forward past the trail plays my first enabled saved move (my turn, followed by an auto reply) or the reply that would be auto-played (opponent turn). Keys are ignored with modifiers, while typing, or while a dialog is open.

#### Scenario: Step back and forward
- **WHEN** I am at 1.e4 e5 2.Nf3 and press ← twice then →
- **THEN** the position after 1.e4 e5 is shown and the move list still shows 2.Nf3

### Requirement: Gap callout and biggest gap
The web builder SHALL, on my turn with no enabled own move, show "This position is a gap" with an "Autofill this gap" button when the position is needed, or "No move saved here" (optional) when it is rare; outside the biggest gap it SHALL offer "Go to your biggest gap" with its incidence.

#### Scenario: Rare position
- **WHEN** the position's incidence is below the threshold and no own move is saved
- **THEN** "No move saved here" is shown without an autofill button

### Requirement: Autofill weights dialog
The web app SHALL offer an autofill dialog where exactly 6 points are distributed between Effectiveness, Soundness and Learnability (default 2/2/2); Autofill is enabled only when all 6 are assigned.

#### Scenario: Points left
- **WHEN** only 5 points are assigned
- **THEN** "Assign 1 more point" is shown and Autofill is disabled

### Requirement: Autofill run
The web app SHALL, for a gap, call autofill with that gap without saving any move itself (the server saves the moves leading to the gap as autofilled), calling it repeatedly while the server reports `remaining`, up to 60 calls, refreshing repertoire data every 3 calls; a 404 after the first call ends the run. Stop cancels after the current call, and the result is toasted ("Autofill added N moves", "… before you stopped it", or "Nothing to autofill here").

#### Scenario: Call cap
- **WHEN** the server keeps answering `remaining: true`
- **THEN** the run stops after 60 calls

#### Scenario: Failure
- **WHEN** a call fails
- **THEN** the run stops and the error message is shown

#### Scenario: Reply leading to the gap is autofilled
- **WHEN** a white repertoire has 1.e4 e5 2.Bc4 and the gap after 1.e4 c5 is autofilled from the builder
- **THEN** the web app sends no request to save moves, and 1…c5 is stored with source `autofill`, so "Remove autofilled moves" removes it

### Requirement: Remove autofilled and trim in settings
The web app SHALL confirm "Remove autofilled moves?" (disabled when there are none) and, for trimming, first run a dry run: with 0 moves it shows "Nothing to trim: every move is still needed", otherwise it asks "Trim N moves?" and on confirmation trims and shows "Trimmed N moves".

#### Scenario: Nothing to trim
- **WHEN** the dry run reports 0
- **THEN** no confirmation dialog opens
