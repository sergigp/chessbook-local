# Tasks

## 1. Server

- [x] 1.1 `PlanFinder.find` returns `{ plans, pending }` with `pending` true when the network budget was exceeded; `/plans` route returns it; verify with a positions route test using an explorer whose network lookups hang (fails before the change), and the existing plans test asserting `pending: false`

## 2. Web

- [x] 2.1 `usePlans` fetches the `{ plans, pending }` answer, selects `plans` (so `builder-view.tsx` is unchanged) and refetches every `PENDING_POLL_MS` while pending (capped by `MAX_PENDING_POLLS`); verify `pnpm check` is green

## Workflow follow-up

- Sync specs, archive the change and open the PR with `/openspec:finish`.
