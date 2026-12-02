# Tasks

## 1. Shared study URL rule

- [x] 1.1 Add `packages/domain/src/repertoire/lichess-study-url.ts` (`LICHESS_STUDY_URL`, `isLichessStudyUrl`) with a test covering accepted and rejected URLs from the spec; verify with vitest.
- [x] 1.2 Make `apps/server/src/domain/pgn/lichess-study.ts` use `LICHESS_STUDY_URL`; verify `lichess-study.test.ts` still passes.

## 2. Web study form

- [x] 2.1 Use `isLichessStudyUrl` in `StudyForm`; verify `pnpm check` is green.

## Workflow follow-up

- Sync specs and archive the change with `/opsx:archive`.
