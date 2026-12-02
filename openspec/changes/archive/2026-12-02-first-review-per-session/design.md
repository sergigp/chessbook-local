# Design

## Context

The engine already emits a `review` effect per correct answer carrying `firstInSession` (used for the daily count).
The answerer applies `reviewSrsCard` for every review effect. See proposal.md - Why.

## Goals / Non-Goals

**Goals:** the session's first grade of a move decides its schedule; retries can't erase a failure.

**Non-Goals:** changing grading rules, retry queueing/cap, review-log outcomes, summary accuracy, or FSRS parameters.

## Decisions

- **First correct answer per session sets the card** (vs. worst grade of the session, or applying retries as extra
  reviews). The first answer is the honest recall signal; retries happen minutes later from short-term memory. Using
  `firstInSession` reuses existing state, needs no new persisted data, and keeps the engine pure. "Worst grade" would
  need to defer or redo the review and is equivalent in practice, since the first answer of a failed move is its worst.
- **Applies to complete-lines later passes too.** A second clean pass of the same move in one session is a same-day
  repeat with no recall value; treating every in-session repeat the same keeps one simple rule. (Open question answered
  autonomously: scope is "any repeat in the session", not only retries.)
- **Later answers stay logged** with their outcome (`correct`/`hinted`/`revealed`, and `wrong` for mistakes) so history
  is complete.
- Change is in the answerer (`applyEffects`): skip the card update when `!effect.firstInSession`.

## Risks / Trade-offs

- [In `lines-every-time`, repeated clean passes no longer strengthen the card] → intended; same-day repeats carry
  little signal under FSRS anyway.
- [Sessions started before deploy whose first answer was already applied] → unaffected; `gradedMoveIds` is persisted in
  session state, so `firstInSession` stays correct when resumed.
