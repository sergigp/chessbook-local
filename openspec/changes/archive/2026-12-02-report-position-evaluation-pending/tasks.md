# Tasks

## 1. Domain contract

- [x] 1.1 Add required `evaluationPending: boolean` to `PositionReport` in `packages/domain/src/explorer/position-report.ts` and verify `pnpm check` typechecks after the following groups

## 2. Server

- [x] 2.1 Add a failing positions route test: explorer cached, position evaluation slow (never resolves within the budget) → `pending: false`, `evaluationPending: true`, no `evaluation`
- [x] 2.2 In `position-reporter.ts`, prefetch the position evaluation when missing and return `evaluationPending` from `evaluator.isPending`; verify the new test passes and existing report tests include `evaluationPending: false` where the evaluation is cached

## 3. Web

- [x] 3.1 Make `isStreaming` true while `report.evaluationPending`; add/adjust a unit test and update web fixtures building a `PositionReport`; verify with vitest

## 4. Integration

- [x] 4.1 Run `pnpm check` green and prettier on touched files

## Workflow follow-up

- Sync specs, archive the change and open the PR with /openspec:finish.
