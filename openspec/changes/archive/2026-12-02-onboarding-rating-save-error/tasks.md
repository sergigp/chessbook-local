# Tasks

## 1. Onboarding Continue

- [x] 1.1 Add a failing test in `onboarding-screen.test.tsx`: PATCH /api/settings returns 500 → step 1 stays and an error toast is shown (verify: `pnpm --filter web exec vitest run onboarding`)
- [x] 1.2 In `onboarding-screen.tsx`, advance to step 2 only in `onSuccess`, toast the error in `onError`, show `loading` on Continue while pending (verify: test from 1.1 and the existing test pass)
- [x] 1.3 Run `pnpm check` and format touched files with prettier (verify: green)

## Workflow follow-up

- Sync specs and archive the change with `/opsx:archive`.
