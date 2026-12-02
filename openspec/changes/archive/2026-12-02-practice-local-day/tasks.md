# Tasks

## 1. Test setup

- [x] 1.1 Pin `TZ=UTC` in `apps/server/vitest.config.ts` and verify `pnpm vitest run --project server` stays green

## 2. Local day key

- [x] 2.1 Add failing tests in `daily-activity.test.ts` for `dayOf` and `streak` under `America/Los_Angeles` (17:00
      local = 01:00Z next day) and across a DST change; verify they fail against the UTC implementation
- [x] 2.2 Make `dayOf` return the local calendar date and step the streak back by calendar day; verify the new tests
      pass
- [x] 2.3 Update the `DailyActivity` doc comment to say local day; verify `pnpm check` is green

## Workflow follow-up

- Sync specs, archive the change and open the PR with /openspec:finish.
