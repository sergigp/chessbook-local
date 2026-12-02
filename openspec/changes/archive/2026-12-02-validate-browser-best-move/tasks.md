# Tasks

## 1. Validate and normalise bestUci

- [x] 1.1 Add `IllegalMove` tagged error to `packages/domain/src/explorer/errors.ts`; verify typecheck passes
- [x] 1.2 In `EvaluationRecorder.record`, convert `bestUci` with `toStandardUci` on the normalised position, returning `IllegalMove` ("Illegal move") when illegal, before reading the cache; verify with route tests in `positions.test.ts` for an illegal move (400, nothing stored) and `e1h1` castling (stored as `e1g1`)
- [x] 1.3 Confirm `positions.ts` maps the new error to 400 (it already answers any recorder error with 400 and its message, no edit needed) and run `pnpm check` green

## Workflow follow-up

- Sync specs, archive the change, push and open the PR with /openspec:finish.
