# Design

## Context

`appendNote` in `pgn-importer.ts` uses `text.includes(comment)`. Notes are built by joining comments with `\n`, and
an imported comment may itself span several lines (blank lines removed, whitespace collapsed per line).

## Goals / Non-Goals

**Goals:** skip a comment only when it is already present as whole line(s); keep re-imports idempotent.

**Non-Goals:** fuzzy matching (case, punctuation), de-duplicating lines already repeated in stored notes, changing the
4000-character cap.

## Decisions

- **Line-aligned containment**: test `` `\n${text}\n`.includes(`\n${comment}\n`) ``. This matches a single- or multi-line
  comment only at line boundaries, which is exactly what earlier imports produce (`text + '\n' + comment`).
  Alternative: exact equality of the whole note — rejected, it would re-append a comment on every re-import once a
  second comment was merged into the note (breaks the "Same PGN twice" scenario).
- **Self-answered open question**: notes edited by hand that contain the comment with different surrounding whitespace
  on the same line are treated as different → comment appended. Conservative: never lose user-visible text.

## Risks / Trade-offs

- [A note truncated at 4000 chars may cut the last comment mid-line, so a re-import appends again] → the cap keeps the
  note at 4000 chars, so the appended text is sliced off; no growth.
