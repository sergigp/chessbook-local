# Tasks

## Walking skeleton

- [x] Create every type and signature of design.md `## Types & Signatures` in the files it names, wired end to end:
  `WinningThreshold` + `Settings.winningThreshold` (default 1.5), `PositionAssessment`/`SideAssessment`, `LineEnd`,
  `PositionReport.lineEnd`; server `line-end.ts` (`isWinningFor` → false, `firstWinningIndex` → undefined),
  `assessPosition` (→ level material, empty lists), `analyseRepertoire` 4th param + `missingEvaluations: []`,
  `RepertoireAnalysis.unevaluated` (optional), `analysisVersion` 4th param (existing callers and
  `analysis-version.test.ts` pass 1.5), `AnalysedRepertoire.winningThreshold`, `CoverageCalculatorDeps.evaluator`
  (passed in `app-composition.ts` and every test construction; the `coverageCalculator` helper of
  `repertoires.test.ts` defaults to `fakeEvaluator()`); web `lib/winning-threshold.ts`, `lib/line-end.ts` (trivial
  bodies), `replyStatus`/`chooseAutoReply` optional `lineEnded` param (ignored), `ReplyStatus` `optional` with label
  "Optional", `LineEndCallout` rendering its props, builder and settings screen untouched in behaviour;
  `in-process-api` `seed.evaluation`; smoke `ChessbookApi.recordEvaluation` and `winningThreshold: 1.5` in `reset()`.
  Done when `pnpm check` is green with no new test.

## Behaviour

- [x] `should update the winning threshold` (settings.test.ts): PATCH stores and returns 2.5.
- [x] `should accept only the winning threshold choices` (winning-threshold.test.ts): the schema's choices.
- [x] `should fill a missing winning threshold with the default` (stored-settings.test.ts).
- [x] `should fail to update with a winning threshold outside the choices` (settings.test.ts): 400.
- [x] `should not list a gap whose position is winning` (repertoires.test.ts): coverage calculator looks evaluations
  up cache-only and the walk ends lines at winning positions.
- [x] `should count an advantage at the threshold as winning for either side` (line-end.test.ts).
- [x] `should count a mate for the side as winning and a mate against it as not` (line-end.test.ts).
- [x] `should count a winning position as covered and record no gap after it` (repertoire-analysis.test.ts).
- [x] `should walk only stored replies after a winning position` (repertoire-analysis.test.ts).
- [x] `should list a winning gap below the winning threshold setting` (repertoires.test.ts): the setting is read.
- [x] `should list a gap whose position is winning for the opponent` (repertoires.test.ts).
- [x] `should queue the evaluation of a gap without one` (repertoires.test.ts): `evaluator.prefetch(unevaluated)`.
- [x] `should ask for the evaluations of walked positions not in the snapshot` (repertoire-analysis.test.ts).
- [x] `should recompute the memoised gaps once a gap's evaluation arrives` (repertoires.test.ts): version includes the
  winning threshold; cache hit re-checks `unevaluated`.
- [x] `should recompute the memoised gaps once a gap's evaluation is replaced by a winning one` (repertoires.test.ts):
  `RepertoireAnalysis` gains optional `evaluated` and `lineEnds`; `evaluationsUnchanged` replaces `noneEvaluated` in
  the coverage calculator's cache hit.
- [x] `should list the evaluated positions and the line ends` (repertoire-analysis.test.ts).
- [x] `should list a line end as a gap again once its evaluation drops below the winning threshold`
  (repertoires.test.ts).
- [x] `should stop autofilling a line at a winning position` (repertoires.test.ts): `endsLine` in `fillGap` and
  `fillReply`.
- [x] `should report the line end with an assessment at a winning position` (positions.test.ts): `findLineEnd` and
  `assessPosition` material.
- [x] `should find the first winning position along a line` (line-end.test.ts).
- [x] `should say material is level and find nothing at the start position` (position-assessment.test.ts).
- [x] `should count the material balance from my side` (position-assessment.test.ts).
- [x] `should find passed pawns` (position-assessment.test.ts).
- [x] `should find doubled, isolated and backward pawns in order` (position-assessment.test.ts).
- [x] `should flag a king still in the centre` (position-assessment.test.ts).
- [x] `should flag a king with few shielding pawns` (position-assessment.test.ts).
- [x] `should flag the side at least two minor pieces behind in development` (position-assessment.test.ts).
- [x] `should report where the line ended past the winning position` (positions.test.ts): no assessment past it.
- [x] `should report no line end below the winning threshold` (positions.test.ts).
- [x] `should save the winning threshold` (settings-screen.test.tsx): the "Winning lines" card.
- [x] `should label each winning threshold and parse it back` (lib/winning-threshold.test.ts).
- [x] `should explain a winning position and end the line there` (builder-screen.test.tsx): `LineEndCallout` in the
  builder, gap callout hidden, plans fetched at the line end.
- [x] `should describe the line end from my side` (lib/line-end.test.ts).
- [x] `should format a mate for me` (lib/line-end.test.ts).
- [x] `should give no advice without an assessment` (lib/line-end.test.ts).
- [x] `should label replies optional and not auto-play after a move that wins` (builder-screen.test.tsx).
- [x] `should mark an unanswered reply optional once the line has ended` (lib/reply-status.test.ts).
- [x] `should not choose a reply once the line has ended` (lib/auto-reply.test.ts).
- [x] `should note where the line ended past the winning position` (builder-screen.test.tsx).
- [x] `should note where the line ended` (lib/line-end.test.ts).

## End to end

- [x] `should end a winning line and explain the position` (smoke-tests/specs/builder.spec.ts).
- [x] `should keep settings across a reload` (smoke-tests/specs/settings.spec.ts): the added "+2.0" winning threshold
  step.

## Verification

- [x] Run `pnpm build`, `scripts/run-tests.sh --lint` and `scripts/run-tests.sh --coverage --e2e`; all green.
- [x] After the memoisation tasks above, run `pnpm build`, `scripts/run-tests.sh --lint` and
  `scripts/run-tests.sh --coverage --e2e` again; all green.
- [x] Real app, isolated (CLAUDE.md "Running the real app isolated"): import `1.e4 e5 2.Nf3` into "White openings"
  via the API, `curl GET /api/repertoires/:id/gaps?limit=5` (wait while the overview says `updating`), then
  `POST /api/positions/evaluation` the first gap's EPD at `cp: 200` (white) / `-200` (black) depth 245, and
  `curl` the gaps again: the first gap of the first answer is gone from the second.
- [x] Real app, isolated, headless browser (Playwright MCP): record `cp: 180, bestUci: d8e7` for the position after
  1.e4 e5 2.Nf3 f6 3.Nxe5, open `/repertoires/<white>/build?line=e2e4,e7e5,g1f3,f7f6,f3e5` → the panel shows
  "You're winning (+1.8): this line can end here", "Engine's best move: Qe7", "You are up 1 point of material", and
  any listed reply reads "Optional"; play 3…Qe7 → the "This line ended after 3.Nxe5 (+1.8)…" note; screenshot both.
- [x] Real app, isolated, headless browser: Settings shows the "Winning lines" card with +1.5 selected; choose +2.5,
  reload → +2.5 selected and `GET /api/settings` has `winningThreshold: 2.5`; screenshot the card.
