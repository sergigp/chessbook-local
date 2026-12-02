# Tasks

## 1. Count moves per game

- [x] 1.1 Add a route test in `apps/server/src/application/http/games.test.ts` with one game repeating `Nf3 Nf6 Ng1 Ng8` three times; verify it fails before the fix (`added: 4`)
- [x] 1.2 De-duplicate `(position, move)` per game in `tallyMoves`; verify the new and existing import tests pass with `pnpm check`

## Workflow follow-up

- Sync the delta into `openspec/specs/game-review/spec.md` and archive the change.
