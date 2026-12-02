# Tasks

## 1. Domain and server

- [x] 1.1 Add `RemoveMoveResult` schema and `UndoUnavailable` error to `packages/domain` (verify: `pnpm check` typechecks)
- [x] 1.2 Add `RemovedMoveStash` port + in-memory implementation with TTL and size cap, and `listByMove` on the review-log repository; use the transaction scope's cards and logs (verify: typecheck)
- [x] 1.3 `removeMove` snapshots a single removed move (move, card, reviews, note) in the transaction and returns its `undoToken`; add `restoreMove` (verify: route tests in 1.4)
- [x] 1.4 Add `POST /:id/moves/restore` route mapping `UndoUnavailable` to 409, with tests for exact restore, reused token, move saved again and multi-move removal without token (verify: `vitest run apps/server/src/application/http/repertoires.test.ts`)

## 2. Web

- [x] 2.1 `useMoveAction` remove returns `{ removed, undoToken }`; builder Undo calls the restore endpoint (verify: `pnpm check` green)

## Workflow follow-up

- Sync specs and archive the change.
