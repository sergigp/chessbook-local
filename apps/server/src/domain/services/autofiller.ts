import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import { playLine, playUci, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import { GapNotFound, type RepertoireNotFound } from '../repertoire/errors';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ExplorerPosition } from '../explorer/explorer-position';
import type { RatingBand } from '../explorer/rating-band';
import { chooseAutofillMove, MIN_AUTOFILL_GAMES } from '../repertoire/autofill-choice';
import { moveCharacteristics, type MoveCharacteristics } from '../repertoire/move-characteristics';
import { newRepertoireMove } from '../repertoire/new-move';
import type { GapCandidate } from '../repertoire/gap-candidate';
import { replyProbabilities } from '../repertoire/repertoire-analysis';
import { buildRepertoireGraph, withOrphans } from '../repertoire/repertoire-graph';
import type { Evaluator } from '../../infrastructure/repositories/cloud-eval-evaluator';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import type { AnalysedRepertoire, CoverageCalculator, ExplorerLookup } from './coverage-calculator';
import { findRepertoire } from '../repertoire/repertoire-lookup';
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
  readonly coverage: CoverageCalculator;
  readonly explorer: ExplorerClient;
  readonly evaluator: Evaluator;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}

/** State of one autofill call. */
interface Fill {
  readonly repertoire: Repertoire;
  readonly threshold: number;
  readonly band: RatingBand;
  readonly weights: AutofillWeights;
  readonly budget: LookupBudget;
  readonly stored: Set<string>;
  readonly answered: Set<Epd>;
  added: number;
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
   * walks opponent replies ≥ threshold (saved as `mine: false`) and recurses until below threshold or 24 plies.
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
        await deps.moves.delete(removed.map((move) => move.id));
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
    const fill = start(analysed);
    await fillGapFromStart(deps, fill, gap);
    return Result.ok({ added: fill.added, remaining: budget.exhausted() });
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
  const attempted = new Set<Epd>();
  let added = 0;
  for (let round = 0; round < MAX_GAPS_PER_REQUEST; round++) {
    const analysed = await deps.coverage.analyse(repertoire, budget.lookup);
    const gap = analysed.analysis.gaps.find((candidate) => !attempted.has(candidate.epd) && include(candidate));
    if (!gap || budget.exhausted()) return { added, remaining: budget.exhausted() };
    attempted.add(gap.epd);
    const fill = start(analysed);
    await fillGapFromStart(deps, fill, gap);
    added += fill.added;
  }
  return { added, remaining: true };
}

function startFill(analysed: AnalysedRepertoire, weights: AutofillWeights, budget: LookupBudget): Fill {
  return {
    repertoire: analysed.repertoire,
    threshold: analysed.threshold,
    band: analysed.band,
    weights,
    budget,
    stored: new Set(analysed.moves.map((move) => `${move.epd}|${move.uci}`)),
    answered: new Set(analysed.moves.filter((move) => move.mine && !move.disabled).map((move) => move.epd)),
    added: 0,
  };
}

/** Saves the moves leading to the gap (e.g. the opponent reply 1…c5) so the filled lines are reachable, then fills it. */
async function fillGapFromStart(deps: Deps, fill: Fill, gap: GapCandidate): Promise<void> {
  for (const move of playLine(gap.line) ?? []) await save(deps, fill, move);
  await fillGap(deps, fill, gap);
}

/** Saves the best move at an own-turn gap, then the needed replies, recursing into the positions they reach. */
async function fillGap(deps: Deps, fill: Fill, gap: GapCandidate): Promise<void> {
  if (gap.line.length >= MAX_AUTOFILL_PLIES || fill.answered.has(gap.epd)) return;
  const choice = await chooseMove(deps, fill, gap.epd);
  const played = choice && playUci(gap.epd, choice.uci);
  if (!played) return;
  await save(deps, fill, played);
  fill.answered.add(gap.epd);
  const position = await fill.budget.lookup(played.epdAfter, fill.band);
  if (!position) return;
  const needed = replyProbabilities(played.epdAfter, position).filter(
    (reply) => gap.incidence * reply.probability >= fill.threshold,
  );
  for (const reply of needed) {
    const answer = playUci(played.epdAfter, reply.uci);
    if (!answer) continue;
    await save(deps, fill, answer);
    const line = [...gap.line, played.uci, reply.uci];
    await fillGap(deps, fill, { epd: reply.epdAfter, line, incidence: gap.incidence * reply.probability });
  }
}

async function chooseMove(deps: Deps, fill: Fill, epd: Epd): Promise<MoveCharacteristics | undefined> {
  const band = await fill.budget.lookup(epd, fill.band);
  if (!band) return undefined;
  const masters = await deps.explorer.masters(epd, { cacheOnly: true });
  if (!masters) deps.explorer.prefetch([{ source: 'masters', epd }]);
  const evaluations = await candidateEvaluations(deps.evaluator, epd, band);
  const candidates = moveCharacteristics(epd, band, masters, evaluations).filter(
    (candidate) => !fill.stored.has(`${epd}|${candidate.uci}`),
  );
  return chooseAutofillMove(candidates, fill.weights);
}

async function candidateEvaluations(evaluator: Evaluator, epd: Epd, band: ExplorerPosition) {
  const candidates = moveCharacteristics(epd, band, undefined, { after: new Map() }).filter(
    (candidate) => candidate.games >= MIN_AUTOFILL_GAMES,
  );
  const before = await evaluator.evaluate(epd, { cacheOnly: true });
  const after = new Map<Epd, Evaluation | undefined>();
  for (const candidate of candidates) {
    after.set(candidate.epdAfter, await evaluator.evaluate(candidate.epdAfter, { cacheOnly: true }));
  }
  const unknown = [...(before ? [] : [epd]), ...[...after].filter(([, value]) => !value).map(([key]) => key)];
  if (unknown.length > 0) evaluator.prefetch(unknown);
  return { before, after };
}

async function save(deps: Deps, fill: Fill, played: PlayedMove): Promise<void> {
  const key = `${played.epdBefore}|${played.uci}`;
  if (fill.stored.has(key)) return;
  const move: RepertoireMove = newRepertoireMove(
    RepertoireMoveId.parse(deps.ids.next()),
    fill.repertoire,
    played,
    'autofill',
    deps.clock.now(),
  );
  await deps.moves.insert([move]);
  fill.stored.add(key);
  fill.added++;
}

/** Cache first; at most `max` network requests, after which lookups are unavailable. */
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
