# Tasks

## 1. Explorer back-off

- [x] 1.1 Add tests in `lichess-explorer-client.test.ts`: after a failed lookup, a second lookup and a prefetch of the same resource make no request and are not pending; after 1 minute (advanced clock) the lookup hits the network again — verify they fail before the fix
- [x] 1.2 Implement the per-resource `unavailableUntil` map with `EXPLORER_RETRY_AFTER_MS = 60_000` in `lichess-explorer-client.ts` (set on failed download, checked in `load`, `prefetch` and `drain`) and verify the new tests pass
- [x] 1.3 Update the `ExplorerClient` doc comment to mention the back-off and verify `pnpm check` is green

## Workflow follow-up

- Sync specs, archive the change, push and open the PR (`/openspec:finish`).
