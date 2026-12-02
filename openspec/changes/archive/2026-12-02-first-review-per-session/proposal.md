# Proposal

## Why

A failed move (wrong attempt or revealed) is re-asked at the end of the session, and the clean retry a few minutes later
is applied as a second Good review that sets the final schedule. The earlier failure barely affects the interval: a
revealed move ends up due in 3 days, exactly like a move answered cleanly first try, which defeats spaced repetition.

## What Changes

- Only the first correct answer of a move within a session reviews (reschedules) its card.
- Later correct answers of the same move in the same session (end-of-session retries, later passes in complete-lines
  modes) are still logged with their outcome and still drive the session (correct count, retries, summary), but no
  longer change the card.
- Example: Nf3 answered after one mistake stays Hard (due in 2 days) and d3 revealed stays Again (due next day) even
  after clean retries; previously both ended due in 3 days.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `practice-scheduling`: "Every correct answer is a review" becomes "first correct answer per session is the review";
  later answers in the session are logged only.

## Impact

- `apps/server/src/domain/services/practice-answerer.ts` (apply review only when `firstInSession`).
- `apps/server/src/application/http/practice.test.ts` (expected cards after retries).
- No API shape, schema or migration change. Web unaffected.
