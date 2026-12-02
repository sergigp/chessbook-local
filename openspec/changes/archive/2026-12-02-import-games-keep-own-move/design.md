# Design

## Context

`repertoireFromTally` walks the move tally from the start; at my turn it takes my single most played move (≥ `minGames`)
and only consults the repertoire through an `isStored(move)` predicate that decides whether to emit the move. It never
knows whether the position already has a different own move.

## Goals / Non-Goals

**Goals:** never add an own move at a position where the repertoire already has one.

**Non-Goals:** reporting conflicts like the PGN import does; changing opponent reply selection; changing `minGames`
semantics.

## Decisions

- **Pass a second predicate `hasOwnMove(epd)`** to `repertoireFromTally`, computed by the importer from the stored
  moves with `mine = true`. When it holds at my turn, the candidates are the tally moves that are stored, filtered by
  `minGames`; all of them are walked (they are already in the repertoire, so walking several alternatives only adds
  opponent replies under the user's own choices). Alternative considered: keep adding and report a conflict count like
  the PGN import — rejected because "build from my most played moves" should not override a choice the user made.
- **Disabled own moves count as stored own moves.** The user disabled it deliberately; importing a replacement would
  undo that intent. Conservative choice.
- **Stored own moves below `minGames` are not walked.** Replies after them could not reach `minGames` games anyway
  (except via transposition), and it keeps the existing threshold rule uniform.

## Risks / Trade-offs

- [A user who wanted the import to suggest their real move gets nothing at that position] → they can still add it in
  the builder; the import reports fewer moves rather than overriding silently.
