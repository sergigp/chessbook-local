# Proposal

## Why

Undo after removing a single move in the builder re-saves it through `POST /moves`, so it comes back as a `manual`,
enabled move with a fresh practice card: an undone autofilled/imported or disabled move loses its source and disabled
flag, and its practice card, review history and note are gone (cascade-deleted with the move).

## What Changes

- `DELETE /api/repertoires/:id/moves` additionally answers an `undoToken` when exactly one move was removed. The server
  keeps a short-lived snapshot of that move (source, disabled flag, creation time), its practice card, review history
  and note.
- New `POST /api/repertoires/:id/moves/restore` with `{ token }` puts the snapshot back exactly and answers 200 with
  `{ added: 1, removed: 0 }`; an unknown/expired token, or a move that was saved again or is no longer reachable,
  answers 409.
- The builder's Undo calls the restore endpoint instead of re-saving the line.

## Capabilities

### New Capabilities

### Modified Capabilities
- `repertoire-builder`: remove-move endpoint answers an undo token; new restore endpoint; Undo restores the move
  exactly.

## Impact

- `packages/domain` (additive): `RemoveMoveResult` schema, `UndoUnavailable` error.
- Server: `move-editor.ts` (remove snapshots, new `restoreMove`), new in-memory removed-move stash,
  `http/repertoires.ts` route.
- Web: `use-position-report.ts` (`useMoveAction` remove result), `builder-view.tsx` Undo.
