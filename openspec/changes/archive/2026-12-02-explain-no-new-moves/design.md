# Design

## Context

`ImportResult` hard-codes the PGN explanation. The report's `errors` already carries skipped games and lines and is
rendered as a collapsible "problems" list right below.

## Goals / Non-Goals

**Goals:** explanation that is true for both sides' moves and that points to the problems list when it is non-empty.

**Non-Goals:** classifying errors (e.g. "all games skipped" vs "some lines skipped"); the "Your games" text.

## Decisions

- **Pure helper `noNewMovesExplanation(outcome)`** next to the screen, unit-tested; the component just renders it.
  Alternative: inline ternary — rejected, the web tests cover pure logic, not rendered screens.
- **Self-answered open question**: when some problems exist we cannot tell whether every game was skipped or only some
  lines, so the wording covers both ("Every move that could be read…").

## Risks / Trade-offs

- [Wording only] → no data or API risk.
