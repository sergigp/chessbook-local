# Design

## Review

- A winning position ends the line inside the coverage analysis itself (no gap at or after it, coverage 1), not a
  web-only advice (decided: Q1 b); hand-added moves after it are still walked for incidence.
- `winningThreshold` is one more global setting (1 / 1.5 / 2 / 2.5 / 3 pawns, default 1.5), no per-repertoire
  override (decided: Q2 a).
- The explanation is a rule-based assessment computed on the server from the position (material, pawn weaknesses,
  passed pawns, king safety, development) plus the existing masters plans and the evaluation's best move, not an LLM
  (decided: Q3 b).
- Only stored evaluations decide a line end, never a blocking engine call; unknown ones are prefetched and the cached
  analysis is recomputed when one of its `unevaluated` positions gets an evaluation, not on a timer.
- A cached analysis is also recomputed when a replaced evaluation flips one of its `evaluated` positions in or out of
  its `lineEnds` (re-checked on each cache hit), not by clearing the cache on every evaluation save (plan gap fix).
- The position report carries `lineEnd` (first winning position on the line), so the builder needs no extra request,
  not a separate endpoint.
- New public types: `WinningThreshold`, `LineEnd`, `PositionAssessment`, `SideAssessment`, `EvaluationSnapshot`,
  `LineEndInputs`, `LineEndAdvice`, `LineEndCallout`; changed: `Settings`, `PositionReport`, `RepertoireAnalysis`,
  `AnalysisResult`, `AnalysedRepertoire`, `CoverageCalculatorDeps` (+ `evaluator`), `ReplyStatus` (+ `optional`).
- Storage: no migration (the cached analysis JSON gains optional `evaluated`/`lineEnds`); the analysis version gains the winning threshold, so every cached analysis is recomputed
  once. API: additive `winningThreshold` in settings and `lineEnd` in the position report.
- Out of scope: losing positions, a per-repertoire threshold, blocking moves past the end, marking line ends in the
  tree, an engine principal variation (only the stored best move), practice changes.
- Assumptions (decided without asking): eval from the repertoire side's view, mate for it counts; the start position
  can end a line like any other; autofill saves the move or reply that reaches a winning position and nothing after
  it; at a winning opponent-turn position no reply is auto-played; the callout shows in onboarding too.
- Risks: background evaluation of every walked position without one can queue many cloud/local-engine requests on a
  big repertoire (deduplicated, 30 min back-off for unknown ones); each cache hit does one cache-only evaluation
  lookup per walked position; coverage and gaps of existing repertoires change once evaluations arrive.
- Check: the test names in ## Test Plan are the behaviour contract; review those and the verification report, not the
  prose below.

## Diagrams

Colours: green = new, yellow = changed, red = removed, plain = unchanged.

```mermaid
---
title: New and changed types
---
classDiagram
  classDef new fill:#d4f5d4,stroke:#2e7d32
  classDef changed fill:#fff1c2,stroke:#b58900
  classDef removed fill:#f8d4d4,stroke:#c62828,stroke-dasharray:4
  class Settings { winningThreshold: WinningThreshold }
  class WinningThreshold { 1 | 1.5 | 2 | 2.5 | 3 }
  class PositionReport { lineEnd?: LineEnd }
  class LineEnd { ply; evaluation; assessment? }
  class PositionAssessment { material; mine; theirs }
  class SideAssessment { strengths[]; weaknesses[] }
  class RepertoireAnalysis { unevaluated?; evaluated?; lineEnds? }
  class AnalysedRepertoire { winningThreshold }
  class LineEndAdvice { title; bestMove?; material; sections }
  Settings --> WinningThreshold
  PositionReport --> LineEnd
  LineEnd --> PositionAssessment
  PositionAssessment --> SideAssessment
  AnalysedRepertoire --> RepertoireAnalysis
  LineEndAdvice ..> LineEnd : derived from
  class Settings:::changed
  class WinningThreshold:::new
  class PositionReport:::changed
  class LineEnd:::new
  class PositionAssessment:::new
  class SideAssessment:::new
  class RepertoireAnalysis:::changed
  class AnalysedRepertoire:::changed
  class LineEndAdvice:::new
```

```mermaid
---
title: CoverageCalculator.analyse with line ends
---
sequenceDiagram
  participant Caller
  participant CC as CoverageCalculator
  participant Cache as CoverageCacheRepository
  participant Ev as Evaluator
  participant Walk as analyseRepertoire
  Caller->>CC: analyse(repertoire, lookup?)
  CC->>CC: analysisSubject (threshold, band, winningThreshold, version)
  CC->>Cache: find(repertoire.id)
  alt same version
    CC->>Ev: evaluate(epd, cacheOnly) for each cached unevaluated and evaluated
    alt none newly evaluated and no line end flipped
      CC->>Ev: prefetch(unevaluated)
      CC-->>Caller: cached analysis
    end
  end
  loop until nothing missing
    CC->>Walk: analyseRepertoire(graph, threshold, explorer, { evaluations, winningThreshold })
    Walk-->>CC: analysis, missing, missingEvaluations
    CC->>Ev: evaluate(epd, cacheOnly) for each missing evaluation
  end
  CC->>Ev: prefetch(analysis.unevaluated)
  CC->>Cache: save (when complete)
  CC-->>Caller: AnalysedRepertoire
```

## Types & Signatures

```ts
// packages/domain/src/settings/winning-threshold.ts
export const WINNING_THRESHOLDS = [1, 1.5, 2, 2.5, 3] as const;
/** Advantage in pawns, from the repertoire side's point of view, at which a line ends. */
export const WinningThreshold = z.literal(WINNING_THRESHOLDS);
export type WinningThreshold = z.infer<typeof WinningThreshold>;
```

```ts
// packages/domain/src/settings/settings.ts
export const Settings = z.object({
  // …existing fields
  winningThreshold: WinningThreshold,
});
export const DEFAULT_SETTINGS: Settings; // gains winningThreshold: 1.5
```

```ts
// packages/domain/src/explorer/position-assessment.ts
export const SideAssessment = z.object({ strengths: z.array(z.string()), weaknesses: z.array(z.string()) });
export type SideAssessment = z.infer<typeof SideAssessment>;
/** A position described from the repertoire side's point of view (rules in the position-explorer spec). */
export const PositionAssessment = z.object({ material: z.string(), mine: SideAssessment, theirs: SideAssessment });
export type PositionAssessment = z.infer<typeof PositionAssessment>;
```

```ts
// packages/domain/src/explorer/line-end.ts
/** First position of a report's line winning for the repertoire side by at least the winning threshold. */
export const LineEnd = z.object({
  /** moves from the start position to it (the report's line length when it is the reported position) */
  ply: z.number().int().min(0),
  /** its stored evaluation, White's point of view */
  evaluation: Evaluation,
  /** only when it is the reported position */
  assessment: PositionAssessment.optional(),
});
export type LineEnd = z.infer<typeof LineEnd>;
```

```ts
// packages/domain/src/explorer/position-report.ts
export const PositionReport = z.object({
  // …existing fields
  lineEnd: LineEnd.optional(),
});
```

```ts
// apps/server/src/domain/repertoire/line-end.ts
/** `side` is at least `winningThreshold` pawns ahead; a mate for `side` counts, a mate against it never does. */
export function isWinningFor(evaluation: Evaluation, side: Side, winningThreshold: number): boolean;
/** Index of the first evaluation winning for `side`; undefined when none (unknown evaluations never win). */
export function firstWinningIndex(
  evaluations: readonly (Evaluation | undefined)[],
  side: Side,
  winningThreshold: number,
): number | undefined;
```

```ts
// apps/server/src/domain/explorer/position-assessment.ts
/** Material, strengths and weaknesses of both sides, from `side`'s point of view (pure, chessops board). */
export function assessPosition(epd: Epd, side: Side): PositionAssessment;
```

```ts
// apps/server/src/domain/repertoire/repertoire-analysis.ts
/** Stored evaluations known so far: a missing key is not looked up yet, `undefined` means none stored. */
export type EvaluationSnapshot = ReadonlyMap<Epd, Evaluation | undefined>;

export interface LineEndInputs {
  readonly evaluations: EvaluationSnapshot;
  readonly winningThreshold: number;
}

export const RepertoireAnalysis = z.object({
  // …existing fields
  /** walked positions outside ended lines without a stored evaluation; absent when none or without line-end inputs */
  unevaluated: z.array(Epd).optional(),
  /** walked positions outside ended lines, plus each line end, that had a stored evaluation; absent when none */
  evaluated: z.array(Epd).optional(),
  /** the positions where a line ended (subset of `evaluated`); absent when none */
  lineEnds: z.array(Epd).optional(),
});

export interface AnalysisResult {
  readonly analysis: RepertoireAnalysis;
  readonly missing: readonly Epd[];
  /** walked positions (outside ended lines) whose evaluation is not in the snapshot */
  readonly missingEvaluations: readonly Epd[];
}

/** Without `lineEnds` the walk is exactly today's. With it: see the repertoire-management spec. */
export function analyseRepertoire(
  graph: RepertoireGraph,
  threshold: number,
  explorer: ExplorerSnapshot,
  lineEnds?: LineEndInputs,
): AnalysisResult;
```

```ts
// apps/server/src/domain/repertoire/analysis-version.ts
export function analysisVersion(
  moves: readonly RepertoireMove[],
  threshold: number,
  bandKey: string,
  winningThreshold: number,
): string;
```

```ts
// apps/server/src/domain/services/coverage-calculator.ts
export interface AnalysedRepertoire {
  // …existing fields
  readonly winningThreshold: number;
}
export interface CoverageCalculatorDeps {
  // …existing deps
  readonly evaluator: Evaluator;
}
// CoverageCalculator interface unchanged.
// private noneEvaluated is replaced by:
// evaluationsUnchanged(evaluator: Evaluator, analysis: RepertoireAnalysis, side: Side, winningThreshold: number):
//   Promise<boolean>
```

```ts
// apps/server/src/domain/services/position-reporter.ts
// PositionReporterDeps and PositionReporter unchanged; assembleReport adds `lineEnd` (private findLineEnd helper).
```

```ts
// apps/server/src/domain/services/autofiller.ts
// Autofiller unchanged; private Fill gains `winningThreshold`; private endsLine(evaluator, fill, epd): Promise<boolean>.
```

```ts
// apps/server/src/app-composition.ts
// createCoverageCalculator({ …, evaluator }) (tests: the repertoires.test.ts `coverageCalculator` helper defaults
// to fakeEvaluator()).
```

```ts
// apps/web/src/lib/winning-threshold.ts
export const WINNING_THRESHOLD_OPTIONS: readonly { readonly id: string; readonly label: string }[]; // '1' → '+1.0' …
export function toWinningThreshold(id: string): WinningThreshold;
```

```ts
// apps/web/src/lib/line-end.ts
export interface LineEndSection {
  readonly title: string; // 'Your strengths' | 'Your weaknesses' | 'Their strengths' | 'Their weaknesses'
  readonly items: readonly string[];
}
export interface LineEndAdvice {
  /** `You're winning (+1.8): this line can end here` */
  readonly title: string;
  /** SAN of the evaluation's best move at the position */
  readonly bestMove?: string | undefined;
  readonly material: string;
  /** non-empty sections only, in the order above */
  readonly sections: readonly LineEndSection[];
}
/** The evaluation from `side`'s point of view: `+1.8`, `-0.4`, `#3` (mate for `side`), `#-2` (mate against it). */
export function formatAdvantage(evaluation: Evaluation, side: Side): string;
/** Advice at the winning position itself; undefined when the line end carries no assessment. */
export function lineEndAdvice(lineEnd: LineEnd, side: Side, epd: Epd): LineEndAdvice | undefined;
/** `This line ended after 3.Nxe5 (+1.8). Moves from here are optional.` (`at the start position` for ply 0). */
export function lineEndedNote(lineEnd: LineEnd, side: Side, sans: readonly string[]): string;
```

```ts
// apps/web/src/lib/reply-status.ts
export type ReplyStatus = 'prepared' | 'gap' | 'rare' | 'optional';
/** …; unanswered replies are `optional` once the line has ended. */
export function replyStatus(
  candidate: ReplyCandidate,
  answered: ReadonlySet<string>,
  incidence: number | undefined,
  threshold: number | undefined,
  lineEnded?: boolean,
): ReplyStatus;
```

```ts
// apps/web/src/lib/auto-reply.ts
/** …; undefined once the line has ended. */
export function chooseAutoReply(
  candidates: readonly ReplyCandidate[],
  answered: ReadonlySet<string>,
  incidence: number | undefined,
  threshold: number | undefined,
  lineEnded?: boolean,
): Uci | undefined;
```

```tsx
// apps/web/src/components/builder/line-end-callout.tsx
export interface LineEndCalloutProps {
  readonly advice: LineEndAdvice;
  readonly plans: readonly Plan[] | undefined;
  readonly plansLoading: boolean;
  readonly side: Side;
}
/** <section aria-label="Line end">: heading = advice.title, "Engine's best move: X", material, <PlansList>, sections. */
export function LineEndCallout(props: LineEndCalloutProps): JSX.Element;
```

```tsx
// apps/web/src/components/builder/reply-list.tsx
// STATUS_LABEL gains optional: 'Optional'.
// apps/web/src/components/builder/builder-view.tsx
// lineEnd = report?.lineEnd; advice = lineEnd && lineEndAdvice(lineEnd, side, report.epd);
// usePlans(line, side, plansOn || advice !== undefined); chooseAutoReply(…, lineEnd !== undefined);
// gap callout only when !lineEnd; <LineEndCallout> when advice (both turns); lineEndedNote when lineEnd && !advice;
// ReplyList statusOf passes lineEnd !== undefined.
// apps/web/src/screens/settings-screen.tsx
// <Card title="Winning lines"> with the text of the spec and <Segmented label="Winning threshold"
//   options={WINNING_THRESHOLD_OPTIONS} value={String(settings.winningThreshold)}
//   onChange={(id) => save({ winningThreshold: toWinningThreshold(id) })} />.
```

```ts
// apps/web/src/test-support/in-process-api.ts
// seed.evaluation(moves: string, score: { cp: number } | { mate: number }, bestUci?: string): Promise<void>
//   → POST /api/positions/evaluation { epd: epdAfterLine(parseMoves(moves)), ...score, depth: 245, bestUci }.
```

```ts
// smoke-tests/helpers/api.ts
// ChessbookApi.recordEvaluation(epd: string, cp: number, bestUci?: string): POST /api/positions/evaluation depth 245;
// reset() also sends winningThreshold: 1.5.
```

## Call Stack

Analysis (overview, gaps, tree, trim, report incidence, autofill):
1. `CoverageCalculator.analyse(repertoire, lookup?)` → `analysisSubject` → `settingsOrDefaults(settings.get())` →
   `winningThreshold`; `analysisVersion(moves, threshold, band.key, winningThreshold)`.
2. Cache hit on version → `evaluationsUnchanged(evaluator, cached.analysis, graph.side, winningThreshold)`:
   `evaluator.evaluate(epd, { cacheOnly: true })` for each of `unevaluated` and `evaluated`; unchanged when every
   `unevaluated` is still unknown and, for every `evaluated` position, `isWinningFor(evaluation, side,
   winningThreshold)` equals its membership in `lineEnds` → `evaluator.prefetch(unevaluated)` → return the cached
   analysis. Otherwise fall through to compute.
3. `computeAnalysis` → `analyseWithLookups(graph, threshold, winningThreshold, explorerLookup, evaluationLookup)`:
   loop `analyseRepertoire(graph, threshold, explorerSnapshot, { evaluations, winningThreshold })`; for each
   `missing` → explorer lookup; for each `missingEvaluations` → `evaluator.evaluate(epd, { cacheOnly: true })`; stop
   when both are empty.
4. Inside the walk, `visit(epd, incidence, line, ply, ended)`: `record`; if not `ended`, look the evaluation up
   (absent key → `missingEvaluations`; `undefined` → `unevaluated`; stored → `evaluated`; `isWinningFor(evaluation,
   graph.side, winningThreshold)` → `ended = true`, `lineEnds`, and the position's coverage is 1). `visitOwn` adds a gap only when
   `!ended`; `visitOpponent` with `ended` walks stored replies only. Descendants inherit `ended`.
5. `evaluator.prefetch(analysis.unevaluated ?? [])`; cache when complete (as today).

Position report:
1. `GET /api/positions/report` → `PositionReporter.report(repertoireId, line)` → `walkLine` → `loadSources` (current
   evaluation) → …existing steps.
2. `findLineEnd(deps, repertoire, walked, sources.evaluation)`: settings → `winningThreshold`; `evaluator.evaluate(epd,
   { cacheOnly: true })` for `walked.epds` except the last, plus `sources.evaluation` for the last →
   `firstWinningIndex(evaluations, repertoire.side, winningThreshold)` → `{ ply, evaluation, assessment: ply ===
   line.length ? assessPosition(walked.epd, repertoire.side) : undefined }` or undefined.
3. `assembleReport` adds `lineEnd`.

Autofill:
1. `Autofiller.autofill` → `coverage.analyse(repertoire, budget.lookup)` (gaps exclude ended lines) →
   `startFill(analysed, …)` with `winningThreshold: analysed.winningThreshold`.
2. `fillGap`: after `save(played)` → `endsLine(evaluator, fill, played.epdAfter)` (`evaluate` cache-only +
   `isWinningFor(…, fill.repertoire.side, fill.winningThreshold)`) → true: return without replies.
3. `fillReply`: after `save(answer)` → `endsLine(…, reply.epdAfter)` → true: return without `fillGap`.

Builder:
1. `BuilderView` → `usePositionReport` → `report.lineEnd`.
2. `lineEndAdvice(lineEnd, side, report.epd)` → `formatAdvantage`, `playUci(epd, bestUci).san`, sections from
   `assessment.mine/theirs`.
3. Own turn: `isGap && tools && !lineEnd` → gap callout; `advice` → `<LineEndCallout advice plans={usePlans(…).data}>`;
   `lineEnd && !advice` → `lineEndedNote(lineEnd, side, sans)`.
4. Opponent turn: same callout/note; `chooseAutoReply(…, true)` → undefined (no auto play, no forward step);
   `replyStatus(…, true)` → `optional` for unanswered replies.

Settings:
1. `SettingsScreen` → `Segmented` change → `save({ winningThreshold: toWinningThreshold(id) })` →
   `PATCH /api/settings` → `validator('json', SettingsPatch)` (400 outside the choices) → `SettingsManager.update`.

## Test Plan

1. Through the entry point
   - `apps/server/src/application/http/settings.test.ts`
     - `should update the winning threshold`: PATCH `{"winningThreshold":2.5}` → 200 with `{ ...DEFAULT_SETTINGS,
       winningThreshold: 2.5 }`; the repository holds the same.
     - `should fail to update with a winning threshold outside the choices`: PATCH `{"winningThreshold":1.2}` over an
       unmigrated database → 400 with the validator's `{ error: 'Invalid request: …' }`.
   - `apps/server/src/application/http/repertoires.test.ts`
     - `should not list a gap whose position is winning`: onboarding line, recorded explorer, evaluator seeded with
       the position after 1.e4 c5 at `{ cp: 200 }` → gaps start with the position after 1.e4 e6 and do not contain
       1.e4 c5.
     - `should list a winning gap below the winning threshold setting`: same, settings `winningThreshold: 2.5` → 1.e4 c5
       is still the first gap.
     - `should list a gap whose position is winning for the opponent`: 1.e4 c5 seeded at `{ cp: -200 }` → still the
       first gap.
     - `should queue the evaluation of a gap without one`: no evaluations seeded → the evaluator's `prefetched`
       contains the position after 1.e4 c5.
     - `should recompute the memoised gaps once a gap's evaluation arrives`: gaps requested (1.e4 c5 first), then
       `evaluator.save(c5, { cp: 200, … })`, gaps requested again with the same calculator → 1.e4 c5 gone.
     - `should recompute the memoised gaps once a gap's evaluation is replaced by a winning one`: c5 seeded at
       `{ cp: 50 }`, gaps requested (1.e4 c5 first), then `evaluator.save(c5, { cp: 200, … })`, gaps again → 1.e4 c5
       gone.
     - `should list a line end as a gap again once its evaluation drops below the winning threshold`: c5 seeded at
       `{ cp: 200 }`, gaps requested (no 1.e4 c5), then `evaluator.save(c5, { cp: 50, … })`, gaps again → 1.e4 c5
       first.
     - `should stop autofilling a line at a winning position`: the setup of `should autofill a gap with the most
       effective move and its needed replies` plus the position after the move it chooses seeded at +2.0 for the
       repertoire side → only the leading moves and that move are saved; `added` counts them; no reply after it.
   - `apps/server/src/application/http/positions.test.ts`
     - `should report the line end with an assessment at a winning position`: white repertoire, evaluator seeded with
       the position after `e2e4,e7e5,g1f3,f7f6,f3e5` at `{ cp: 180, depth: 30, bestUci: 'd8e7', source: 'cloud' }` →
       report has `lineEnd: { ply: 5, evaluation, assessment: { material: 'You are up 1 point of material', mine: {
       strengths: [], weaknesses: [] }, theirs: { strengths: [], weaknesses: [] } } }`.
     - `should report where the line ended past the winning position`: same seed, line one move longer (`d8e7`) →
       `lineEnd: { ply: 5, evaluation }` without `assessment`.
     - `should report no line end below the winning threshold`: same position at `{ cp: 120 }` → no `lineEnd`.
   - `apps/web/src/screens/settings-screen.test.tsx`
     - `should save the winning threshold`: choose "+2.0" → one `PATCH /api/settings` with `{ winningThreshold: 2 }`,
       "+2.0" checked, stored settings have 2.
   - `apps/web/src/screens/builder-screen.test.tsx`
     - `should explain a winning position and end the line there`: recorded API, white repertoire, `seed.evaluation`
       of the position after 1.e4 e5 2.Nf3 f6 3.Nxe5 at `{ cp: 180 }` with best move `d8e7`, builder at that line →
       heading "You're winning (+1.8): this line can end here", "Engine's best move: Qe7", "You are up 1 point of
       material", the plans list or its empty message; no "This position is a gap".
     - `should label replies optional and not auto-play after a move that wins`: line 1.e4 e5 2.Nf3 seeded, builder
       at 1.e4 e5 2.Nf3 f6, evaluation of the position after 3.Nxe5 seeded winning; play 3.Nxe5 on the board → it is
       saved, the URL stays at that line (no reply auto-played), the callout shows, and every listed unanswered reply
       reads "Optional", none "Needs a move".
     - `should note where the line ended past the winning position`: same seed, builder one move further (3…Qe7) →
       "This line ended after 3.Nxe5 (+1.8). Moves from here are optional." and no gap callout.
3. Below the entry point
   - `packages/domain/src/settings/winning-threshold.test.ts`
     - `should accept only the winning threshold choices`: 1, 1.5, 2, 2.5, 3 parse; 0.5, 1.2, 3.5, '1.5' fail.
   - `apps/server/src/domain/settings/stored-settings.test.ts`
     - `should fill a missing winning threshold with the default`: stored record without it → 1.5.
   - `apps/server/src/domain/repertoire/line-end.test.ts`
     - `should count an advantage at the threshold as winning for either side`: +150 white / -150 black at 1.5 →
       true; +149 → false; +150 for a black repertoire → false.
     - `should count a mate for the side as winning and a mate against it as not`.
     - `should find the first winning position along a line`: `[undefined, +20, +200, +300]` → 2; none → undefined.
   - `apps/server/src/domain/repertoire/repertoire-analysis.test.ts`
     - `should count a winning position as covered and record no gap after it`: the snapshot of `should cover needed
       replies…` with the position after 1.e4 c5 winning → coverage 1, no gaps, `unevaluated` lists the other walked
       positions without an evaluation.
     - `should walk only stored replies after a winning position`: position after 1.e4 winning with 1…e5 2.Nf3
       stored → positions recorded are the start, 1.e4, 1…e5 and 2.Nf3 lines only; no gaps.
     - `should ask for the evaluations of walked positions not in the snapshot`: empty evaluation snapshot →
       `missingEvaluations` lists every walked position; without `lineEnds` it is empty and `unevaluated` absent.
     - `should list the evaluated positions and the line ends`: snapshot with 1.e4 c5 winning and 1.e4 e6 at +0.3 →
       `evaluated` holds both, `lineEnds` only 1.e4 c5; nothing after 1.e4 c5 in either.
   - `apps/server/src/domain/explorer/position-assessment.test.ts`
     - `should say material is level and find nothing at the start position`.
     - `should count the material balance from my side`: up a knight → "You are up 3 points of material"; down a
       pawn → "You are down 1 point of material".
     - `should find passed pawns`.
     - `should find doubled, isolated and backward pawns in order`.
     - `should flag a king still in the centre`: no castling rights, king on e1, opponent queen on board.
     - `should flag a king with few shielding pawns`.
     - `should flag the side at least two minor pieces behind in development`.
   - `apps/web/src/lib/line-end.test.ts`
     - `should describe the line end from my side`: white +1.8 and black -1.8 both → "+1.8", best move SAN, sections
       in order without empty ones.
     - `should format a mate for me`: `#3`.
     - `should give no advice without an assessment`.
     - `should note where the line ended`: ply 5 → "after 3.Nxe5"; ply 0 → "at the start position".
   - `apps/web/src/lib/reply-status.test.ts`
     - `should mark an unanswered reply optional once the line has ended`; prepared stays prepared.
   - `apps/web/src/lib/auto-reply.test.ts`
     - `should not choose a reply once the line has ended`.
   - `apps/web/src/lib/winning-threshold.test.ts`
     - `should label each winning threshold and parse it back`: '+1.0' … '+3.0'; ids round-trip.
4. End to end
   - `smoke-tests/specs/builder.spec.ts`
     - `should end a winning line and explain the position`: `api.recordEvaluation(<EPD after 1.e4 e5 2.Nf3 f6
       3.Nxe5>, 180, 'd8e7')`, open the builder of "White openings" at that line → the callout heading and
       "Engine's best move: Qe7" are visible.
   - `smoke-tests/specs/settings.spec.ts`
     - `should keep settings across a reload`: one more step choosing "+2.0" under Winning lines, still selected
       after the reload.
