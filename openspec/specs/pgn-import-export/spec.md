# pgn-import-export Specification

## Purpose
Users can add moves to a repertoire from PGN text (pasted or from a file) or from a Lichess study, and can download a repertoire as a single PGN. Import merges every game and nested variation into the repertoire without duplicating existing moves, turns PGN comments into notes and reports what it skipped; export writes the enabled move tree with notes as comments, in a form that imports back to the same moves.

## Requirements

### Requirement: Import endpoint
The system SHALL expose `POST /api/repertoires/:id/import` taking a JSON body with exactly one of `pgn` (string of 1 to 20,000,000 characters) or `studyUrl` (Lichess study URL), and SHALL answer 200 with an import report `{ gamesRead, movesAdded, conflicts, errors }`.

#### Scenario: PGN import
- **WHEN** `{ "pgn": "1. e4 e5 (1... c5 2. Nf3) 2. Nf3 *\n\n1. d4 *" }` is posted to a white repertoire with no moves
- **THEN** the response is 200 with `{ gamesRead: 2, movesAdded: 6, conflicts: 1, errors: [] }`

#### Scenario: Body validation
- **WHEN** the body has an empty `pgn`, both `pgn` and `studyUrl`, neither of them, an unknown extra key, or a `studyUrl` that is not a Lichess study URL
- **THEN** the response is 400 and nothing is imported

#### Scenario: Unknown repertoire
- **WHEN** the repertoire id does not exist
- **THEN** the response is 404 with `{ error: "Repertoire <id> not found" }`

#### Scenario: No game with moves
- **WHEN** the PGN text contains no game with at least one move (for example `hello world`, or only whitespace)
- **THEN** the response is 422 with `{ error: "No game with moves found in the PGN" }` and nothing is imported

### Requirement: Accepted PGN content
The system SHALL read every game of a PGN text, including multiple games separated by blank lines, headers, nested variations at any depth, comments, NAGs and move annotations, and SHALL skip tokens it does not understand.

#### Scenario: Several games
- **WHEN** the text holds `1. e4 *`, `1. d4 d5 *` and a game with only headers
- **THEN** three games are read, and the report counts all of them in `gamesRead`

#### Scenario: Annotations dropped
- **WHEN** moves are written as `1. e4!? e5?!`
- **THEN** the moves e4 and e5 are imported without the annotations

#### Scenario: Zero castling notation
- **WHEN** castling is written as `0-0` or `0-0-0`
- **THEN** it is read as `O-O` / `O-O-O`

### Requirement: Standard starting position and variant only
The system SHALL import only games that start from the standard initial position in standard chess: a game with a `Variant` header other than `Standard`, `Chess` or `From Position` (case-insensitive) is skipped, and a game with a `FEN` header that does not normalise to the start position is skipped.

#### Scenario: Other variant
- **WHEN** a game has `[Variant "Atomic"]`
- **THEN** none of its moves are imported and `errors` contains `Game N: skipped, unsupported variant Atomic`

#### Scenario: Set-up position
- **WHEN** a game has a `FEN` header of another position
- **THEN** none of its moves are imported and `errors` contains `Game N: skipped, it does not start from the standard position`

#### Scenario: FEN of the start position
- **WHEN** a game's `FEN` header is the start position (with any counters)
- **THEN** the game is imported normally

### Requirement: Every line imported, illegal lines cut
The system SHALL import the main line and every variation of each game, and SHALL stop a line at its first illegal or unreadable move, skipping that move and everything after it in that line while keeping the moves before it and sibling variations.

#### Scenario: Illegal move in main line and in a variation
- **WHEN** game 3 with `[Event "Bad"]` is `1. e4 e5 (1... Nf3 2. d4) 2. Ke3 Nc6 *`
- **THEN** only e4 and e5 are imported and `errors` is `["Game 3 (Bad): illegal move 2. Ke3, rest of the line skipped", "Game 3 (Bad): illegal move 1... Nf3, rest of the line skipped"]`

### Requirement: Import error messages
The system SHALL label each import error with the 1-based game number, followed by the game's `Event` in parentheses when it is present and not `?`, and SHALL write the move as `<move number>. <san>` for white or `<move number>... <san>` for black; errors are listed main line before variations, game by game.

#### Scenario: Game without event
- **WHEN** the first game has no `Event` header (or `Event "?"`) and is skipped
- **THEN** its message starts with `Game 1:`

### Requirement: Merge into the repertoire
The system SHALL add every imported move whose position and move are not yet in the repertoire, mark moves played by the repertoire's side as own moves and the others as opponent replies, record them with source `import`, enabled, and the import time as creation time, and leave moves already in the repertoire untouched (including disabled ones).

#### Scenario: Black repertoire
- **WHEN** `1. e4 c5 2. Nf3 d6 *` is imported into a black repertoire
- **THEN** four moves are added, c5 and d6 as own moves and e4 and Nf3 as replies

#### Scenario: Same PGN twice
- **WHEN** the same PGN is imported a second time
- **THEN** the report has `movesAdded: 0` and no move or note is duplicated

#### Scenario: Existing move kept
- **WHEN** the repertoire already has a move at a position and the PGN contains the same move there
- **THEN** the stored move keeps its id, source, creation time and enabled/disabled state

#### Scenario: Creation order
- **WHEN** a PGN is imported
- **THEN** new moves are created in PGN order: each game's main line first, then its variations depth-first, games in order

### Requirement: Transpositions merged on import
The system SHALL key imported moves by normalised position and move, so a position reached through different move orders, games or variations receives each distinct move only once.

#### Scenario: Two move orders
- **WHEN** a PGN contains both `1. Nf3 Nf6 2. Nc3` and `1. Nc3 Nf6 2. Nf3`
- **THEN** a move played after the common position in either line is stored once for that position

### Requirement: Conflicting own moves kept as alternatives
The system SHALL count a conflict each time an imported own move is added at a position that already had a different own move (stored or added earlier in the same import), and SHALL keep the new move as an alternative rather than replacing the old one.

#### Scenario: Different first move
- **WHEN** a white repertoire with 1. e4 e5 imports `1. d4 *\n\n1. e4 e5 2. Nf3 *`
- **THEN** d4 and Nf3 are added, e4 stays, and `conflicts` is 1

#### Scenario: Alternatives inside one PGN
- **WHEN** an empty white repertoire imports `1. e4 *` and `1. d4 *`
- **THEN** both moves are added and `conflicts` is 1

### Requirement: Comments become notes
The system SHALL store the comments written after a move as the note of that position and move, with embedded commands such as `[%clk …]`, `[%cal …]` and `[%csl …]` removed, runs of whitespace inside a line collapsed to one space, blank lines removed, several comments on one move joined by new lines and empty comments ignored; comments before the first move of a game or variation are ignored.

#### Scenario: Commands stripped
- **WHEN** a move has the comment `{ [%cal Gg1f3] develop\n  the   knight }`
- **THEN** its note text is `develop\nthe knight`

#### Scenario: Only a command
- **WHEN** a move's comment is `{ [%clk 0:03:00] }`
- **THEN** no note is written for it

#### Scenario: Two comments
- **WHEN** a move is followed by `{ king pawn } { centre }`
- **THEN** its note text is `king pawn\ncentre`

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

### Requirement: Lichess study import
The system SHALL accept a study URL of the form `http(s)://[www.]lichess.org/study/<8 alphanumeric id>[/<8 alphanumeric chapter id>]` with an optional trailing slash, query or fragment and surrounding whitespace, SHALL fetch the PGN of the whole study (every chapter) or only of the given chapter from Lichess, and SHALL import it like pasted PGN.

#### Scenario: Chapter URL
- **WHEN** `https://lichess.org/study/AbCd1234/XyZ98765` is imported
- **THEN** only that chapter's PGN is fetched and imported

#### Scenario: Rejected URLs
- **WHEN** the URL is not on `lichess.org` (including look-alike hosts), has no scheme, has an id that is not 8 characters, has extra path segments, or is not a study URL
- **THEN** the request is rejected with 400

#### Scenario: Private study of the token owner
- **WHEN** a Lichess token is configured
- **THEN** it is sent as bearer token, so private studies of its owner can be imported

### Requirement: Study errors
The system SHALL answer 422 with `{ error: "Lichess study <url> not found" }` when Lichess reports the study as missing (404) or forbidden (403), and SHALL fail the request as an unexpected failure (500 with `{ error: "Internal server error" }`) when Lichess answers any other error status.

#### Scenario: Unknown study
- **WHEN** Lichess returns 404 for the study
- **THEN** the response is 422 and nothing is imported

#### Scenario: Lichess failure
- **WHEN** Lichess returns 500
- **THEN** the response is 500 with `{ error: "Internal server error" }` and nothing is imported

### Requirement: Export endpoint
The system SHALL expose `GET /api/repertoires/:id/export` answering 200 with the repertoire as plain-text PGN and a `content-disposition: attachment; filename="<name>.pgn"` header where quotes, backslashes, control and non-ASCII characters of the name are replaced by `_`, and 404 with `{ error: "Repertoire <id> not found" }` for an unknown repertoire.

#### Scenario: File name
- **WHEN** the repertoire named `Italian "Giuoco"` is exported
- **THEN** the header is `attachment; filename="Italian _Giuoco_.pgn"` and the content type is `text/plain; charset=UTF-8`

### Requirement: Export format
The system SHALL write a repertoire as one PGN game with headers `Event` (the repertoire name, quotes escaped) and `Result "*"`, the move tree from the starting position, and result `*`; at each position the first-created enabled move is the main line and the others follow as variations in creation order.

#### Scenario: Main line and variations
- **WHEN** a white repertoire has, in creation order, the lines e4 e5 Nf3, e4 c5 Nf3 and e4 e5 Bc4
- **THEN** the export is `[Event "White"]\n[Result "*"]\n\n1. e4 e5 ( 1... c5 2. Nf3 ) 2. Nf3 ( 2. Bc4 ) *\n`

#### Scenario: Empty repertoire
- **WHEN** a repertoire without moves is exported
- **THEN** the response is 200 with the headers and no moves

### Requirement: Export skips disabled and unreachable moves
The system SHALL leave out disabled moves and every move that can only be reached through them or that cannot be reached from the starting position through enabled moves.

#### Scenario: Disabled first move
- **WHEN** a white repertoire has 1. e4 e5 and a disabled 1. d4 followed by d5
- **THEN** the export contains only `1. e4 e5`

### Requirement: Export of transpositions and cycles
The system SHALL write the continuations of a position only at the first place it is reached in depth-first order; a later move that transposes into it is written without continuations, and a line that returns to an already-written position ends there.

#### Scenario: Transposition
- **WHEN** a white repertoire has Nf3 Nf6 Nc3 d5 and Nc3 Nf6 Nf3
- **THEN** the export is `1. Nf3 ( 1. Nc3 Nf6 2. Nf3 ) 1... Nf6 2. Nc3 d5 *` and d5 appears once

#### Scenario: Repetition cycle
- **WHEN** a repertoire contains Nf3 Nf6 Ng1 Ng8 Nf3
- **THEN** the export is `1. Nf3 Nf6 2. Ng1 Ng8 *`

### Requirement: Notes exported as comments
The system SHALL write each exported move's note as a comment right after the move, with any `}` removed from the text.

#### Scenario: Note on a move
- **WHEN** e4 has the note `Best by test`
- **THEN** the export contains `1. e4 { Best by test }`

### Requirement: Export and import round trip
The system SHALL produce exports that, imported into an empty repertoire of the same side, recreate exactly the same set of enabled reachable moves (position, move, own/reply) and the same notes, including multi-line notes.

#### Scenario: Round trip
- **WHEN** a black repertoire with several transposing lines and a two-line note is exported and imported into an empty black repertoire
- **THEN** both repertoires hold the same moves and the same notes

#### Scenario: Side not carried
- **WHEN** an export is imported into a repertoire of the other side
- **THEN** own moves and replies are swapped, because the PGN does not record the side

### Requirement: Import screen
The web app SHALL provide an import screen at `/repertoires/:id/import`, reached from the repertoire settings, with a breadcrumb (Home, repertoire name, Import), an explanation naming the side and repertoire, and three sources to choose from: "PGN file", "Lichess study" and "Your games"; the sources are disabled while an import runs.

#### Scenario: Default source
- **WHEN** the screen opens
- **THEN** the PGN source is selected

### Requirement: PGN form
The web app SHALL let the user drop a `.pgn` file, choose one from disk, or paste PGN text, showing the loaded file name (cleared when the text is edited), and SHALL enable "Import moves" only when the text is not blank.

#### Scenario: Dropped file
- **WHEN** a PGN file is dropped on the drop zone
- **THEN** its text fills the PGN field and "<file> loaded" is shown

### Requirement: Study form
The web app SHALL enable "Import study" only when the trimmed URL is a Lichess study URL as accepted by the "Lichess study import" requirement, and SHALL send the trimmed URL.

#### Scenario: Not a study URL
- **WHEN** the field holds `https://lichess.org/abc`
- **THEN** the import button is disabled

#### Scenario: URL the server would reject
- **WHEN** the field holds `https://lichess.org/study/AbCd1234/XyZ98765/extra`, `https://lichess.org/study/AbCd12345` or `https://evil.org/lichess.org/study/AbCd1234`
- **THEN** the import button is disabled

#### Scenario: Chapter URL with surrounding whitespace
- **WHEN** the field holds ` https://lichess.org/study/AbCd1234/XyZ98765 `
- **THEN** the import button is enabled and `https://lichess.org/study/AbCd1234/XyZ98765` is sent

### Requirement: Import result view
The web app SHALL replace the form with a result showing "<n> move(s) added" or "No new moves" (with an explanation that points to the problems list when any were reported), the games read, moves added and alternatives kept (conflicts), a collapsible list of the reported problems when there are any, and actions "Back to the repertoire", "Open the builder" and "Import more"; after a successful import it refreshes the repertoire list, practice overview and games review data.

#### Scenario: Problems listed
- **WHEN** the report has two errors
- **THEN** a collapsed "2 problems while importing" section lists them

#### Scenario: Import more
- **WHEN** the user chooses "Import more"
- **THEN** the form is shown again

#### Scenario: Nothing new and nothing skipped
- **WHEN** a PGN import reports `movesAdded: 0` and no errors
- **THEN** "No new moves" is shown with "Every move in this PGN is already in your repertoire."

#### Scenario: Nothing new because games were skipped
- **WHEN** a PGN import reports `movesAdded: 0` and one error (for example an unsupported Chess960 game)
- **THEN** "No new moves" is shown with "Every move that could be read is already in your repertoire. The problems below list the games and lines that were skipped." and the problem is listed

### Requirement: Import error display
The web app SHALL show a failed import's server error message under the form, and for a study import failing with a 5xx status SHALL show "Lichess did not return this study. Check the URL and that the study is public or unlisted." instead.

#### Scenario: Study not found
- **WHEN** a study import returns 422
- **THEN** the server message `Lichess study <url> not found` is shown

### Requirement: Export download
The web app SHALL offer the export as a direct download link to `/api/repertoires/:id/export` from the repertoire settings.

#### Scenario: Download
- **WHEN** the user follows the export link
- **THEN** the browser downloads `<name>.pgn`
