# Design

## Context

`SessionSummary.correct` is "moves whose first answer this session was Good" (practice-sessions spec, Session
completion and summary); `accuracy` is correct / practiced. The end screen labels it "You played the correct move N
times", which matches the ✓ counter's meaning (`step.correct`, every correct answer) instead.

## Goals / Non-Goals

**Goals:** make the end-screen line describe the number it shows.

**Non-Goals:** changing the summary API, adding a total-correct-answers figure, or changing how accuracy is computed.

## Decisions

- **Reword, don't change the number.** Alternative: show `step.correct` (all correct answers). Rejected: accuracy (X%)
  is first-try based, so pairing it with a total-answers count would be inconsistent, and the spec already says the
  end screen shows the first-try count. Copy-only is the minimal fix.
- **Wording:** "You got N move(s) right on the first try (X%)." — uses the existing `plural` helper ("1 move",
  "4 moves"), parallel to "You practiced N moves.".

## Risks / Trade-offs

- [Users used to the old phrase] → Low impact; the new phrase is strictly more accurate.
