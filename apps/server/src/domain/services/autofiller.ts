import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import { playLine, playUci, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import { GapNotFound, type RepertoireNotFound } from '../repertoire/errors';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { ExplorerPosition } from '../explorer/explorer-position';
import type { RatingBand } from '../explorer/rating-band';
import { chooseAutofillMove, MIN_AUTOFILL_GAMES } from '../repertoire/autofill-choice';
import { moveCharacteristics, type MoveCharacteristics } from '../repertoire/move-characteristics';
import { newRepertoireMove } from '../repertoire/new-move';
import { isWinningFor } from '../repertoire/line-end';
import type { GapCandidate } from '../repertoire/gap-candidate';
import { moveKey, replyProbabilities, type ReplyProbability } from '../repertoire/repertoire-analysis';
import { buildRepertoireGraph, withOrphans } from '../repertoire/repertoire-graph';
import type { Evaluator } from './evaluator';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import type { AnalysedRepertoire, CoverageCalculator, ExplorerLookup } from './coverage-calculator';
import { findRepertoire } from '../repertoire/repertoire-lookup';
import { removeMoves } from '../repertoire/move-removal';
import type { Transactor } from '../../infrastructure/shared/transactor';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';

export interface AutofillRequest {
  readonly weights: AutofillWeights;
  /** fill only this gap; every gap (biggest first) otherwise */
  readonly gapEpd?: Epd | undefined;
  /** band explorer network requests allowed in this call */
  readonly maxLookups?: number | undefined;
}

export type AutofillError = RepertoireNotFound | GapNotFound;

export const DEFAULT_MAX_LOOKUPS = 40;

export const MAX_AUTOFILL_PLIES = 24;

const MAX_GAPS_PER_REQUEST = 200;

interface Deps {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  /** Removes moves together with their notes. */
  readonly transactor: Transactor;
  readonly coverage: CoverageCalculator;
  readonly explorer: ExplorerClient;
  readonly evaluator: Evaluator;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}

/** What one gap fill works with. */
interface Fill {
  readonly repertoire: Repertoire;
  readonly threshold: number;
  readonly band: RatingBand;
  readonly winningThreshold: number;
  readonly weights: AutofillWeights;
  readonly budget: LookupBudget;
}

/**
 * What a gap fill has saved so far. `stored` and `answered` are owned by one fill and grow in place (copying them per
 * saved move made filling a large repertoire quadratic); `added` is threaded through the steps.
 */
interface FillProgress {
  /** `epd|uci` of every stored move */
  readonly stored: Set<string>;
  /** own-turn positions that already have an enabled move */
  readonly answered: Set<Epd>;
  readonly added: number;
}

/** One fill-all-gaps run: which gaps to take and how to start each fill. */
interface GapRun {
  readonly repertoire: Repertoire;
  readonly budget: LookupBudget;
  readonly start: (analysed: AnalysedRepertoire) => Fill;
  readonly include: (gap: GapCandidate) => boolean;
}

interface LookupBudget {
  readonly lookup: ExplorerLookup;
  readonly exhausted: () => boolean;
}

interface FillOutcome {
  readonly added: number;
  readonly remaining: boolean;
}

export interface Autofiller {
  /**
   * Fills gaps (PLAN §5.3): at each own-turn gap saves the best candidate for the weights (`source: 'autofill'`),
   * walks opponent replies ≥ threshold (saved as `mine: false`) and recurses until below threshold, 24 plies, or a
   * position whose stored evaluation is winning for the repertoire side (the line ends there).
   * Network lookups are capped per call; `remaining` tells the client to call again.
   */
  autofill(id: RepertoireId, request: AutofillRequest): Promise<Result<RepertoireDelta, AutofillError>>;
  /** Removes autofilled moves and the moves left unreachable. */
  removeAutofilled(id: RepertoireId): Promise<Result<RepertoireDelta, RepertoireNotFound>>;
}

export function createAutofiller(deps: Deps): Autofiller {
  return {
    autofill: (id, request) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const budget = lookupBudget(deps.explorer, request.maxLookups ?? DEFAULT_MAX_LOOKUPS);
        const start = (analysed: AnalysedRepertoire) => startFill(analysed, request.weights, budget);
        const capped = request.gapEpd
          ? yield* await fillOneGap(deps, repertoire, request.gapEpd, budget, start)
          : await fillAllGaps(deps, repertoire, budget, start);
        return Result.ok({ added: capped.added, removed: 0, remaining: capped.remaining });
      }),
    removeAutofilled: (id) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const graph = buildRepertoireGraph(repertoire.side, await deps.moves.listByRepertoire(id));
        const autofilled = new Set(graph.moves.filter((move) => move.source === 'autofill').map((move) => move.id));
        const removed = withOrphans(graph, autofilled);
        await deps.transactor.run((scope) => removeMoves(scope, removed));
        return Result.ok({ added: 0, removed: removed.length });
      }),
  };
}

async function fillOneGap(
  deps: Deps,
  repertoire: Repertoire,
  gapEpd: Epd,
  budget: LookupBudget,
  start: (analysed: AnalysedRepertoire) => Fill,
): Promise<Result<FillOutcome, GapNotFound>> {
  const analysed = await deps.coverage.analyse(repertoire, budget.lookup);
  const gap = analysed.analysis.gaps.find((candidate) => candidate.epd === gapEpd);
  if (gap) {
    const { added } = await fillGapFromStart(deps, start(analysed), progressOf(analysed), gap);
    return Result.ok({ added, remaining: budget.exhausted() });
  }
  if (budget.exhausted()) return Result.ok({ added: 0, remaining: true });
  // Resuming a capped fill: the gap is answered now, so keep filling the gaps below it.
  if (!analysed.analysis.positions[gapEpd]) {
    return Result.err(new GapNotFound({ epd: gapEpd, message: `No gap at ${gapEpd}` }));
  }
  return Result.ok(await fillAllGaps(deps, repertoire, budget, start, (candidate) => passesThrough(candidate, gapEpd)));
}

function passesThrough(gap: GapCandidate, epd: Epd): boolean {
  return gap.epd === epd || (playLine(gap.line) ?? []).some((move) => move.epdBefore === epd);
}

async function fillAllGaps(
  deps: Deps,
  repertoire: Repertoire,
  budget: LookupBudget,
  start: (analysed: AnalysedRepertoire) => Fill,
  include: (gap: GapCandidate) => boolean = () => true,
): Promise<FillOutcome> {
  return fillNextGap(deps, { repertoire, budget, start, include }, new Set(), 0, 0);
}

/** Fills the biggest gap not attempted yet, re-analysing after each, until none is left or a cap is hit. */
async function fillNextGap(
  deps: Deps,
  run: GapRun,
  attempted: ReadonlySet<Epd>,
  added: number,
  round: number,
): Promise<FillOutcome> {
  if (round >= MAX_GAPS_PER_REQUEST) return { added, remaining: true };
  const analysed = await deps.coverage.analyse(run.repertoire, run.budget.lookup);
  const gap = analysed.analysis.gaps.find((candidate) => !attempted.has(candidate.epd) && run.include(candidate));
  if (!gap || run.budget.exhausted()) return { added, remaining: run.budget.exhausted() };
  const filled = await fillGapFromStart(deps, run.start(analysed), progressOf(analysed), gap);
  return fillNextGap(deps, run, new Set([...attempted, gap.epd]), added + filled.added, round + 1);
}

function startFill(analysed: AnalysedRepertoire, weights: AutofillWeights, budget: LookupBudget): Fill {
  const { repertoire, threshold, band, winningThreshold } = analysed;
  return { repertoire, threshold, band, winningThreshold, weights, budget };
}

function progressOf({ moves }: AnalysedRepertoire): FillProgress {
  return {
    stored: new Set(moves.map((move) => moveKey(move.epd, move.uci))),
    answered: new Set(moves.filter((move) => move.mine && !move.disabled).map((move) => move.epd)),
    added: 0,
  };
}

/** Saves the moves leading to the gap (e.g. the opponent reply 1…c5) so the filled lines are reachable, then fills it. */
async function fillGapFromStart(
  deps: Deps,
  fill: Fill,
  progress: FillProgress,
  gap: GapCandidate,
): Promise<FillProgress> {
  const leading = await (playLine(gap.line) ?? []).reduce<Promise<FillProgress>>(
    async (saved, move) => save(deps, fill, await saved, move),
    Promise.resolve(progress),
  );
  return fillGap(deps, fill, leading, gap);
}

/** Saves the best move at an own-turn gap, then the needed replies, recursing into the positions they reach. */
async function fillGap(deps: Deps, fill: Fill, progress: FillProgress, gap: GapCandidate): Promise<FillProgress> {
  if (gap.line.length >= MAX_AUTOFILL_PLIES || progress.answered.has(gap.epd)) return progress;
  const choice = await chooseMove(deps, fill, progress, gap.epd);
  const played = choice && playUci(gap.epd, choice.uci);
  if (!played) return progress;
  const saved = await save(deps, fill, progress, played);
  const answered = { ...saved, answered: saved.answered.add(gap.epd) };
  if (await endsLine(deps.evaluator, fill, played.epdAfter)) return answered;
  const position = await fill.budget.lookup(played.epdAfter, fill.band);
  if (!position) return answered;
  const needed = replyProbabilities(played.epdAfter, position).filter(
    (reply) => gap.incidence * reply.probability >= fill.threshold,
  );
  return needed.reduce<Promise<FillProgress>>(
    async (filled, reply) => fillReply(deps, fill, await filled, gap, played, reply),
    Promise.resolve(answered),
  );
}

/** Saves a needed opponent reply and fills the position it reaches. */
async function fillReply(
  deps: Deps,
  fill: Fill,
  progress: FillProgress,
  gap: GapCandidate,
  played: PlayedMove,
  reply: ReplyProbability,
): Promise<FillProgress> {
  const answer = playUci(played.epdAfter, reply.uci);
  if (!answer) return progress;
  const saved = await save(deps, fill, progress, answer);
  if (await endsLine(deps.evaluator, fill, reply.epdAfter)) return saved;
  const line = [...gap.line, played.uci, reply.uci];
  return fillGap(deps, fill, saved, { epd: reply.epdAfter, line, incidence: gap.incidence * reply.probability });
}

/** The position's stored evaluation is winning for the repertoire side: the line ends there. */
async function endsLine(evaluator: Evaluator, fill: Fill, epd: Epd): Promise<boolean> {
  const evaluation = await evaluator.evaluate(epd, { cacheOnly: true });
  return evaluation !== undefined && isWinningFor(evaluation, fill.repertoire.side, fill.winningThreshold);
}

async function chooseMove(
  deps: Deps,
  fill: Fill,
  progress: FillProgress,
  epd: Epd,
): Promise<MoveCharacteristics | undefined> {
  const band = await fill.budget.lookup(epd, fill.band);
  if (!band) return undefined;
  const masters = await deps.explorer.masters(epd, { cacheOnly: true });
  if (!masters) deps.explorer.prefetch([{ source: 'masters', epd }]);
  const evaluations = await candidateEvaluations(deps.evaluator, epd, band);
  const candidates = moveCharacteristics(epd, band, masters, evaluations).filter(
    (candidate) => !progress.stored.has(moveKey(epd, candidate.uci)),
  );
  return chooseAutofillMove(candidates, fill.weights);
}

async function candidateEvaluations(evaluator: Evaluator, epd: Epd, band: ExplorerPosition) {
  const candidates = moveCharacteristics(epd, band, undefined, { after: new Map() }).filter(
    (candidate) => candidate.games >= MIN_AUTOFILL_GAMES,
  );
  const before = await evaluator.evaluate(epd, { cacheOnly: true });
  const after = new Map<Epd, Evaluation | undefined>(
    await Promise.all(
      candidates.map(
        async (candidate) =>
          [candidate.epdAfter, await evaluator.evaluate(candidate.epdAfter, { cacheOnly: true })] as const,
      ),
    ),
  );
  const unknown = [...(before ? [] : [epd]), ...[...after].filter(([, value]) => !value).map(([key]) => key)];
  if (unknown.length > 0) evaluator.prefetch(unknown);
  return { before, after };
}

async function save(deps: Deps, fill: Fill, progress: FillProgress, played: PlayedMove): Promise<FillProgress> {
  const key = moveKey(played.epdBefore, played.uci);
  if (progress.stored.has(key)) return progress;
  const id = RepertoireMoveId.parse(deps.ids.next());
  await deps.moves.insert([newRepertoireMove(id, fill.repertoire, played, 'autofill', deps.clock.now())]);
  return { ...progress, stored: progress.stored.add(key), added: progress.added + 1 };
}

/**
 * Cache first; at most `max` network requests, after which lookups are unavailable. The count is shared by every
 * lookup of the call, including those the coverage analysis makes through the callback, so it is kept in a closure.
 */
function lookupBudget(explorer: ExplorerClient, max: number): LookupBudget {
  let left = max;
  let exhausted = false;
  return {
    lookup: async (epd, band) => {
      const cached = await explorer.lichess(epd, band, { cacheOnly: true });
      if (cached) return cached;
      if (left <= 0) {
        exhausted = true;
        return undefined;
      }
      left--;
      return explorer.lichess(epd, band);
    },
    exhausted: () => exhausted,
  };
}
