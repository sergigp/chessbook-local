# Proposal

## Why

While building a repertoire, a line keeps asking for moves even after it reaches a position where I am clearly
winning (+1 to +3 by the engine). Those positions need no more preparation: the line should end there, and the app
should tell me how to play on (the plans) and what to aim at or watch out for (the weaknesses).

## What Changes

- New global setting `winningThreshold` (pawns, from my side's point of view): one of 1, 1.5, 2, 2.5, 3, default
  1.5, chosen on the Settings screen under "Winning lines".
- A position whose cached engine evaluation gives my side at least the threshold (a mate for me counts) **ends the
  line**: it and every position after it are never a gap. Coverage counts it as fully covered, so coverage %, the
  biggest gap, the gaps list, the tree's gap flags and the builder's labels follow. Unknown evaluation = today's
  behaviour; unknown evaluations are fetched in the background and the analysis is recomputed once one arrives, or once a
  replaced evaluation moves a position across the threshold.
- Autofill stops expanding at a position that ends the line (it saves the move that reaches it, nothing after it).
- `GET /api/positions/report` gains `lineEnd` when the position, or one before it on the line, ends the line: its
  ply, its evaluation and, at the winning position itself, a rule-based `assessment` of both sides (material
  balance; isolated, doubled, backward and passed pawns; king safety; development).
- The builder, at the winning position, shows "You're winning (+1.8): this line can end here" with the engine's best
  move, the material balance, the masters plans and the assessment; no gap callout, no autofill, no automatic
  opponent reply, and unanswered replies are labelled "Optional" instead of "Needs a move". Past the winning
  position it notes where the line ended and that moves are optional. Moves can still be added by hand everywhere.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings-and-onboarding`: the `winningThreshold` setting, its values and its Settings screen control.
- `repertoire-management`: winning positions end a line in the coverage analysis (gaps, coverage, memoisation).
- `repertoire-builder`: autofill stops at a winning position; the builder's line-end callout, labels and auto reply.
- `position-explorer`: the position report's `lineEnd` with the position assessment.

## Impact

- Shared package: new `WinningThreshold`, `LineEnd`, `PositionAssessment` schemas; `Settings` and `PositionReport`
  gain a field each (additive).
- Server: coverage analysis (pure walk, coverage calculator and its cache entry, analysis version), autofiller,
  position reporter, new pure `line-end` and `position-assessment` domain modules; composition root passes the
  evaluator to the coverage calculator.
- Web: Settings screen, builder view, reply status / auto reply logic, new line-end callout and `lib/line-end.ts`.
- Storage: no migration (settings are key-value; cached analyses are invalidated by the new version input).
- API: additive fields only. No new runtime dependency.

```mermaid
---
title: "Modules the change touches (green = new, yellow = changed, plain = unchanged caller)"
---
flowchart LR
  classDef new fill:#d4f5d4,stroke:#2e7d32
  classDef changed fill:#fff1c2,stroke:#b58900
  classDef removed fill:#f8d4d4,stroke:#c62828,stroke-dasharray:4
  subgraph shared[packages/domain]
    WT[WinningThreshold]:::new
    LE[LineEnd + PositionAssessment]:::new
    ST[Settings / PositionReport]:::changed
  end
  subgraph server[apps/server domain]
    AN[repertoire-analysis]:::changed
    CC[coverage-calculator]:::changed
    AF[autofiller]:::changed
    PR[position-reporter]:::changed
    LN[line-end]:::new
    PA[position-assessment]:::new
  end
  subgraph web[apps/web]
    BV[builder-view]:::changed
    LC[line-end-callout]:::new
    SS[settings-screen]:::changed
  end
  OV[repertoire-overviewer]
  TB[tree-builder]
  TR[trimmer]
  CC --> AN --> LN
  AF --> CC
  PR --> LN
  PR --> PA
  OV --> CC
  TB --> CC
  TR --> CC
  BV --> LC
```

## Evidence

- Screenshots of the builder at a winning position (callout with best move, material, plans, weaknesses; replies
  labelled "Optional") and at a position after it (line-ended note).
- Screenshot of the Settings screen's "Winning lines" control.
- A terminal session showing `GET /api/repertoires/:id/gaps` before and after recording a winning evaluation for a
  gap position: the gap disappears.
