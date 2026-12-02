## MODIFIED Requirements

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

### Requirement: Saved move actions
The web builder SHALL let me continue down, remove, disable/enable and annotate each saved own move. Removing shows "Removed X" (with Undo restoring it when only that move was removed) or "Removed X and N moves after it". Notes are edited inline (up to 4000 characters, Ctrl/Cmd+Enter saves, blank text removes the note).

#### Scenario: Undo a single removal
- **WHEN** I remove a move with nothing after it and click Undo
- **THEN** the move is restored exactly as it was (source, disabled flag, practice card, review history and note)

## ADDED Requirements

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
