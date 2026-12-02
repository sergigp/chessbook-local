# Tasks

## 1. Keep existing own moves on import

- [x] 1.1 Add a route test in `apps/server/src/application/http/games.test.ts` where the repertoire holds `1.e4 e5 2.Nf3` and games went `2.Bc4`; verify it fails before the fix (Bc4 added)
- [x] 1.2 Add a `hasOwnMove` predicate to `repertoireFromTally` and compute it in `game-repertoire-importer.ts`; verify the new test and existing import tests pass with `pnpm check`

## Workflow follow-up

- Sync the delta into `openspec/specs/game-review/spec.md` and archive the change.
