# Proposal

## Why

PGN import skips a comment when the existing note merely contains it as a substring. A note `Avoid e4 here` silently
drops the imported comment `e4`, so the user loses an annotation without any sign in the report.

## What Changes

- An imported comment is skipped only when the existing note already holds it as whole line(s) (the comment's lines
  appear as consecutive full lines of the note). Otherwise it is appended on a new line, as before.
- Re-importing the same PGN, or a PGN whose comment was appended earlier, still leaves the note unchanged.
- Example: note `Avoid e4 here` + comment `e4` → `Avoid e4 here\ne4` (previously unchanged).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `pgn-import-export`: "Notes merged on import" — "already contains that comment text" becomes "already holds that
  comment as whole line(s)".

## Impact

- `apps/server/src/domain/services/pgn-importer.ts` (`appendNote`).
- `apps/server/src/application/http/imports.test.ts` (regression test).
- No API shape, schema or migration change. Web unaffected.
