# Design

## Context

Moves are rows of `repertoire_move`; `srs_card` and `review_log` reference the move id with `ON DELETE CASCADE`, so
removing a move loses its practice data. Notes are keyed by `(repertoire_id, epd, uci)`. The client's Undo currently
calls `POST /moves` with the line, which creates a new manual move with a new id.

## Goals / Non-Goals

**Goals:** Undo of a single removed move restores it byte-for-byte (id, source, disabled, created_at, card, reviews,
note).

**Non-Goals:** Undo of multi-move removals, trim or remove-autofilled; persisting undo across server restarts.

## Decisions

- **Server-side snapshot + opaque token** rather than shipping the snapshot to the client: the card and review-log
  types are server-internal, and trusting client-sent card data would need validation of every field. The stash is an
  in-memory port (`RemovedMoveStash`) in `infrastructure/repositories/`, keyed by a generated token, with a 10-minute
  TTL (via `Clock`) and at most 50 entries (oldest dropped). Restart loses tokens; acceptable for a 6-second Undo toast.
  Alternative: soft-delete column or a trash table — needs a migration and filtering everywhere; rejected.
- **Alternative rejected: deferred delete on the client** (send DELETE only after the toast closes): the "removed N"
  count is only known from the server and closing the tab would lose the delete.
- **Only single-move removals get a token**, matching the existing UI rule (Undo only when `removed === 1`).
- **Snapshot and delete in one transaction** (`Transactor`); using the transaction scope's `cards` and `logs`
  repositories. Restore also runs in one transaction.
- **Restore checks:** token must exist, be unexpired and match the repertoire id; the move `(epd, uci)` must not be
  stored; its `epd` must be the start position or the `epdAfter` of a stored move (every stored move is reachable since
  removal always deletes orphans). Any failure → `UndoUnavailable` → 409. The token is consumed
  on every attempt: a failed restore cannot become valid later.
- **Review logs** are re-inserted in their original order (new autoincrement ids; ids are not exposed).
- **Response type:** `RemoveMoveResult = RepertoireDelta & { undoToken?: string }` in `packages/domain`; restore answers
  a plain `RepertoireDelta`.

## Risks / Trade-offs

- [In-memory stash is process state] → bounded size and TTL; only an Undo convenience depends on it.
- [Note snapshot taken before notes are deleted on removal] → restore upserts the note, harmless if it still exists.
