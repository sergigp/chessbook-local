# Proposal

## Why

The end screen says "You played the correct move N times (X%)", but N is `summary.correct`: the number of distinct
moves whose first answer this session was clean. The in-session ✓ counter counts every correct answer, so after 6
correct answers the end screen can say "1 time (25%)", which reads as a contradiction.

## What Changes

- Reword the end-screen accuracy line to say what the number is: "You got N move(s) right on the first try (X%)."
- No API or summary change: `summary.correct` and `accuracy` keep their meaning (first-try clean moves / practiced).

## Capabilities

### New Capabilities

### Modified Capabilities
- `practice-sessions`: the End screen requirement pins the first-try wording of the accuracy line.

## Impact

- `apps/web/src/screens/practice/practice-summary.tsx` (copy only) and a new component test.
