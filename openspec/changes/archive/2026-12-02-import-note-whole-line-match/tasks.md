# Tasks

## 1. Line-aligned note merge

- [x] 1.1 Add a test in `imports.test.ts` where note `Avoid e4 here` gets comment `e4` and expect `Avoid e4 here\ne4`; verify it fails before the fix.
- [x] 1.2 Change `appendNote` in `pgn-importer.ts` to skip only line-aligned matches; verify the new test and the existing note/re-import tests pass with `pnpm check`.

## Workflow follow-up

- Sync specs and archive the change with `/opsx:archive`.
