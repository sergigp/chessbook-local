# chess-positions Specification

## Purpose
Every chess position in the system is identified by a normalised EPD string, and every move by standard UCI. This capability defines how positions are normalised so that the same position reached by different move orders (transpositions) has one identity, how moves are encoded and validated (UCI, SAN, castling, promotions), and how lines of moves are written and played from the starting position. Standard chess only.

## Requirements

### Requirement: EPD format
The system SHALL identify a position by an EPD made of exactly four space-separated fields: piece placement, side to move (`w` or `b`), castling rights (`-` or one to four of `KQkq`) and en passant square (`-` or a square on rank 3 or 6), without halfmove or fullmove counters.

#### Scenario: Start position
- **WHEN** the starting position is identified
- **THEN** its EPD is `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -`

#### Scenario: Value with move counters rejected as EPD
- **WHEN** an API input declared as EPD is `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1`
- **THEN** it is rejected with the message `Invalid EPD`

#### Scenario: Malformed EPD rejected
- **WHEN** an API input declared as EPD has a side other than `w`/`b`, an en passant square on a rank other than 3 or 6, a piece letter outside `pnbrqkPNBRQK`, or is empty
- **THEN** it is rejected with the message `Invalid EPD`

#### Scenario: Shape-only validation
- **WHEN** an API input declared as EPD is well-formed but not normalised (for example castling rights in a non-canonical order)
- **THEN** it is accepted as-is without being normalised

### Requirement: EPD normalisation
The system SHALL normalise any legal FEN or EPD (surrounding and repeated whitespace tolerated, counters optional) into the canonical EPD, and SHALL treat an illegal or unparseable position as having no EPD.

#### Scenario: Counters dropped
- **WHEN** the FEN `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1` (or the same with any counters) is normalised
- **THEN** the result is the start EPD

#### Scenario: Whitespace tolerated
- **WHEN** a FEN with leading, trailing or repeated spaces between fields is normalised
- **THEN** the result is the same as for the cleanly spaced FEN

#### Scenario: Illegal position
- **WHEN** the input is not a FEN, has no kings, or leaves the side not to move in check
- **THEN** no EPD is produced

### Requirement: En passant square only when capturable
The system SHALL keep the en passant square in an EPD only when an en passant capture is legal in that position, and SHALL write `-` otherwise.

#### Scenario: Double push without a capturer
- **WHEN** 1. e4 is played from the start
- **THEN** the EPD is `rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -`

#### Scenario: Capturable double push
- **WHEN** the line e2e4 a7a6 e4e5 d7d5 is played
- **THEN** the EPD ends with ` w KQkq d6`

#### Scenario: Pseudo-legal but pinned capture
- **WHEN** a position has an en passant square whose only capturing pawn is pinned to its king
- **THEN** the en passant square is written as `-`

#### Scenario: FEN input with a useless en passant square
- **WHEN** a FEN with an en passant square that no pawn can capture is normalised
- **THEN** the EPD has `-` as en passant field

### Requirement: Castling rights normalisation
The system SHALL write castling rights in canonical `KQkq` order and SHALL drop rights that cannot exist because the king or the rook has moved or is missing.

#### Scenario: King move drops both rights
- **WHEN** the line e2e4 e7e5 e1e2 is played
- **THEN** the EPD is `rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPPKPPP/RNBQ1BNR b kq -`

#### Scenario: Rights without rooks
- **WHEN** the FEN `4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1` is normalised
- **THEN** the castling field is `-`

#### Scenario: Non-canonical order
- **WHEN** a FEN with castling field `qkQK` and all four rooks and kings on their squares is normalised
- **THEN** the castling field is `KQkq`

### Requirement: Transpositions share one position
The system SHALL give the same EPD to the same position regardless of the move order or number of moves that reached it, so that moves, notes, caches and statistics keyed by position are shared across transpositions.

#### Scenario: Knight move orders
- **WHEN** the lines g1f3 g8f6 b1c3 and b1c3 g8f6 g1f3 are played
- **THEN** both end at the same EPD

#### Scenario: Repetition
- **WHEN** a line returns to an earlier position (for example g1f3 g8f6 f3g1 f6g8)
- **THEN** the EPD equals the EPD of that earlier position (the start position here)

### Requirement: Standard UCI move encoding
The system SHALL store and exchange moves as standard UCI: from square, to square and an optional lowercase promotion piece (`q`, `r`, `b`, `n`), matching `^[a-h][1-8][a-h][1-8][qrbn]?$`; anything else is rejected with `Invalid UCI move`.

#### Scenario: Valid moves
- **WHEN** `e2e4`, `e1g1`, `a7a8q` or `h2h1n` is given
- **THEN** it is accepted

#### Scenario: Invalid moves
- **WHEN** `e2e9`, `i2i4`, `e7e8k`, `E2E4`, `e2`, `e2e4q1`, `O-O` or an empty string is given
- **THEN** it is rejected with `Invalid UCI move`

### Requirement: Castling encoded as a two-square king move
The system SHALL encode castling as the king moving two squares (`e1g1`, `e1c1`, `e8g8`, `e8c8`), and SHALL accept king-takes-own-rook castling (`e1h1`, `e1a1`, as used by the Lichess explorer) as input, converting it to the two-square form.

#### Scenario: King-to-rook input
- **WHEN** `e1h1` is played in a position where white may castle short
- **THEN** the move is recorded as `e1g1` with SAN `O-O`

#### Scenario: Queen side
- **WHEN** `e1a1` is played in a position where white may castle long
- **THEN** the move is recorded as `e1c1`

#### Scenario: Listed legal moves
- **WHEN** the legal moves of a position where castling is possible are listed
- **THEN** castling appears only in the two-square form and each move appears once

### Requirement: Move legality
The system SHALL play a move on a position only when it is legal there, and SHALL report illegal, malformed or ambiguous moves as not playable.

#### Scenario: Illegal UCI
- **WHEN** `e2e5` is played from the start
- **THEN** the move is not playable

#### Scenario: Illegal SAN
- **WHEN** `Ke2` is played from the start
- **THEN** the move is not playable

#### Scenario: Promotion without piece
- **WHEN** a pawn reaches the last rank with a UCI move that names no promotion piece
- **THEN** the move is not playable

### Requirement: Played move description
The system SHALL describe a played move by its standard UCI, its SAN, the EPD before, the EPD after and the side that played it, identically whether the move was given as UCI or SAN.

#### Scenario: SAN input
- **WHEN** `Nf3` is played from the start
- **THEN** the result is UCI `g1f3`, SAN `Nf3`, side `white`, EPD before the start EPD and EPD after `rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq -`

#### Scenario: Promotions
- **WHEN** `a7a8n` is played in `8/P7/8/8/8/8/8/k6K w - -`
- **THEN** the SAN is `a8=N`, and the SAN `a8=Q+` plays UCI `a7a8q`

#### Scenario: Promotion listing
- **WHEN** the legal moves of a pawn on the seventh rank are listed
- **THEN** each promotion square yields four moves in the order `q`, `r`, `b`, `n`

### Requirement: SAN shape
The system SHALL accept a SAN value of 2 to 10 characters where a SAN is part of a data contract.

#### Scenario: Too short
- **WHEN** a SAN of one character is validated
- **THEN** it is rejected

### Requirement: Side to move
The system SHALL derive the side to move from the EPD and SHALL alternate it with every played move, white first from the start position.

#### Scenario: Alternation
- **WHEN** a line is played from the start
- **THEN** even-indexed moves are played by white, odd-indexed by black, and after each move the side to move is the opponent of the mover

### Requirement: Lines of moves
The system SHALL represent a line as a sequence of at most 200 UCI moves from the starting position, and SHALL play a line only when every move is legal in turn.

#### Scenario: Line too long
- **WHEN** a line of 201 moves is given
- **THEN** it is rejected

#### Scenario: Illegal move inside a line
- **WHEN** the line e2e4 e2e4 is played
- **THEN** the whole line is not playable

#### Scenario: Empty line
- **WHEN** the empty line is played
- **THEN** the resulting position is the start position

#### Scenario: Line from another position
- **WHEN** a line is played from a given EPD instead of the start
- **THEN** its moves are played from that EPD

### Requirement: Line query parameter
The system SHALL accept a line in URLs as comma-separated UCI moves of at most 1200 characters, where the empty string means the start position, and SHALL reject any other form with `Invalid line`.

#### Scenario: Comma separated
- **WHEN** the parameter is `e2e4,e7e5`
- **THEN** the line is e2e4 then e7e5

#### Scenario: Malformed
- **WHEN** the parameter is `e2e4,`, `e2e4,O-O` or `e2e4 e7e5`
- **THEN** it is rejected with `Invalid line`

#### Scenario: Round trip
- **WHEN** a line is written as a parameter and parsed back
- **THEN** the same line is obtained

### Requirement: Full FEN for external services
The system SHALL turn an EPD into a full FEN for external services by appending halfmove clock `0` and fullmove number `1`.

#### Scenario: Start position
- **WHEN** the start EPD is converted
- **THEN** the FEN is `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1`
