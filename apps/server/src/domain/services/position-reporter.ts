import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { sideToMove } from '@chessbook/domain/chess/position';
import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { LineEnd } from '@chessbook/domain/explorer/line-end';
import type { PositionReport } from '@chessbook/domain/explorer/position-report';
import { assessPosition } from '../explorer/position-assessment';
import { firstWinningIndex } from '../repertoire/line-end';
import { EMPTY_RESULTS } from '@chessbook/domain/explorer/results';
import type { SavedMove } from '@chessbook/domain/explorer/saved-move';
import type { RepertoireNotFound } from '../repertoire/errors';
import { type IllegalLine } from '../repertoire/errors';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { Evaluator } from './evaluator';
import type { ExplorerClient, ExplorerRequest } from '../../infrastructure/repositories/lichess-explorer-client';
import type { NoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { OpeningBook, OpeningName } from '../../infrastructure/repositories/tsv-opening-book';
import { withBadges } from '../explorer/candidate-badges';
import { mergeCandidates } from '../explorer/candidate-merge';
import { sortCandidates } from '../explorer/candidate-order';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { walkLine, type WalkedLine } from '../explorer/line-walk';
import { ratingBandFor } from '../explorer/rating-band';
import type { TimeBudget } from '../../infrastructure/shared/time-budget';
import { findRepertoire } from '../repertoire/repertoire-lookup';

export type PositionReportError = RepertoireNotFound | IllegalLine;

export interface PositionReporterDeps {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly notes: NoteRepository;
  readonly settings: SettingsRepository;
  readonly explorer: ExplorerClient;
  readonly evaluator: Evaluator;
  readonly openings: OpeningBook;
  /** How long a request waits for the network before answering with what is cached. */
  readonly budget: TimeBudget;
  /** Probability of reaching `epd` within the repertoire (coverage analysis), when known. */
  readonly incidence?: ((repertoire: Repertoire, epd: Epd) => Promise<number | undefined>) | undefined;
}

/** Candidates below these (and not saved) are not worth a background evaluation. */
const EVALUATE_MIN_SHARE = 0.01;

const EVALUATE_MIN_GAMES = 200;

const CACHE_ONLY = { cacheOnly: true } as const;

interface PositionSources {
  readonly lichess?: ExplorerPosition | undefined;
  readonly masters?: ExplorerPosition | undefined;
  readonly evaluation?: Evaluation | undefined;
  readonly evaluationPending: boolean;
  readonly pending: boolean;
}

export interface PositionReporter {
  /**
   * Everything the builder shows at the position reached by `line` in a repertoire (PLAN §5.1). Cached explorer and
   * eval data is used first; a miss waits for Lichess up to the network budget, then answers with `pending` /
   * `evaluationPending` and keeps fetching in the background. Candidate evaluations missing from the cache are queued (`evaluationPending`).
   */
  report(repertoireId: RepertoireId, line: Line): Promise<Result<PositionReport, PositionReportError>>;
}

export function createPositionReporter(deps: PositionReporterDeps): PositionReporter {
  return {
    report: (repertoireId, line) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, repertoireId);
        const walked = yield* walkLine(line);
        const sources = await loadSources(deps, walked.epd);
        const savedMoves = await listSavedMoves(deps, repertoire.id, walked.epd);
        const ranked = rankCandidates(deps, walked.epd, sources, savedMoves);
        const candidates = await evaluateCandidates(deps.evaluator, ranked);
        const incidence = await deps.incidence?.(repertoire, walked.epd);
        const lineEnd = await findLineEnd(deps, repertoire, walked, sources.evaluation);
        return Result.ok(
          assembleReport(deps, { repertoire, line, walked, sources, savedMoves, candidates, incidence, lineEnd }),
        );
      }),
  };
}

/** The report from everything gathered at the position. */
function assembleReport(
  deps: PositionReporterDeps,
  gathered: {
    readonly repertoire: Repertoire;
    readonly line: Line;
    readonly walked: WalkedLine;
    readonly sources: PositionSources;
    readonly savedMoves: SavedMove[];
    readonly candidates: CandidateMove[];
    readonly incidence: number | undefined;
    readonly lineEnd: LineEnd | undefined;
  },
): PositionReport {
  const { repertoire, line, walked, sources, savedMoves, candidates, incidence, lineEnd } = gathered;
  const opening = deps.openings.nameAlong(walked.epds) ?? explorerOpening(sources);
  const side = sideToMove(walked.epd);
  return {
    epd: walked.epd,
    line,
    sanLine: walked.moves.map((move) => move.san),
    sideToMove: side,
    myTurn: side === repertoire.side,
    openingName: opening?.name,
    eco: opening?.eco,
    incidence,
    results: sources.lichess?.results ?? EMPTY_RESULTS,
    masterResults: sources.masters?.results ?? EMPTY_RESULTS,
    evaluation: sources.evaluation,
    evaluationPending: sources.evaluationPending,
    savedMoves,
    candidates: withBadges(candidates, side),
    pending: sources.pending,
    lineEnd,
  };
}

/**
 * The first position of the line winning for the repertoire side: stored evaluations before the reported position,
 * the report's own evaluation for it. Assessed only when it is the reported position.
 */
async function findLineEnd(
  deps: PositionReporterDeps,
  repertoire: Repertoire,
  walked: WalkedLine,
  evaluation: Evaluation | undefined,
): Promise<LineEnd | undefined> {
  const { winningThreshold } = settingsOrDefaults(await deps.settings.get());
  const before = await Promise.all(walked.epds.slice(0, -1).map((epd) => deps.evaluator.evaluate(epd, CACHE_ONLY)));
  const evaluations = [...before, evaluation];
  const ply = firstWinningIndex(evaluations, repertoire.side, winningThreshold);
  const found = ply === undefined ? undefined : evaluations[ply];
  if (ply === undefined || !found) return undefined;
  const reported = ply === walked.moves.length;
  return { ply, evaluation: found, assessment: reported ? assessPosition(walked.epd, repertoire.side) : undefined };
}

/** Band + masters explorer and the position's evaluation: cache first, then the network within the budget. */
async function loadSources(deps: PositionReporterDeps, epd: Epd): Promise<PositionSources> {
  const band = ratingBandFor(settingsOrDefaults(await deps.settings.get()));
  const cached = await Promise.all([
    deps.explorer.lichess(epd, band, CACHE_ONLY),
    deps.explorer.masters(epd, CACHE_ONLY),
    deps.evaluator.evaluate(epd, CACHE_ONLY),
  ] as const);
  const fetched = cached.every((value) => value !== undefined)
    ? cached
    : await deps.budget.within(
        Promise.all([
          cached[0] ?? deps.explorer.lichess(epd, band),
          cached[1] ?? deps.explorer.masters(epd),
          cached[2] ?? deps.evaluator.evaluate(epd),
        ] as const),
      );
  const [lichess, masters, evaluation] = fetched ?? cached;
  const missing = (
    [
      [lichess, { source: 'lichess', epd, band }],
      [masters, { source: 'masters', epd }],
    ] as const
  ).flatMap(([position, request]): ExplorerRequest[] => (position ? [] : [request]));
  deps.explorer.prefetch(missing);
  if (!evaluation) deps.evaluator.prefetch([epd]);
  return {
    lichess,
    masters,
    evaluation,
    evaluationPending: !evaluation && deps.evaluator.isPending(epd),
    pending: missing.some((request) => deps.explorer.isPending(request)),
  };
}

async function listSavedMoves(deps: PositionReporterDeps, repertoireId: RepertoireId, epd: Epd): Promise<SavedMove[]> {
  const [moves, notes] = await Promise.all([
    deps.moves.listAt(repertoireId, epd),
    deps.notes.listByRepertoire(repertoireId),
  ]);
  return moves.map((move) => ({
    uci: move.uci,
    san: move.san,
    epdAfter: move.epdAfter,
    mine: move.mine,
    source: move.source,
    disabled: move.disabled,
    note: notes.find((note) => note.epd === epd && note.uci === move.uci)?.text,
  }));
}

/** Explorer + saved moves, named after the opening they reach, most played first. */
function rankCandidates(
  deps: PositionReporterDeps,
  epd: Epd,
  sources: PositionSources,
  savedMoves: readonly SavedMove[],
): CandidateMove[] {
  const merged = mergeCandidates({
    epd,
    mover: sideToMove(epd),
    lichess: sources.lichess,
    masters: sources.masters,
    savedUcis: savedMoves.map((move) => move.uci),
  });
  return sortCandidates(
    merged.map((candidate) => {
      const opening = deps.openings.lookup(candidate.epdAfter);
      return opening ? { ...candidate, openingName: opening.name, eco: opening.eco } : candidate;
    }),
  );
}

/** Cached evaluations of the position after each candidate; worthwhile misses are queued, most played first. */
async function evaluateCandidates(
  evaluator: Evaluator,
  candidates: readonly CandidateMove[],
): Promise<CandidateMove[]> {
  const evaluations = await Promise.all(
    candidates.map((candidate) => evaluator.evaluate(candidate.epdAfter, CACHE_ONLY)),
  );
  evaluator.prefetch(
    candidates
      .filter((candidate, index) => !evaluations[index] && worthEvaluating(candidate))
      .map((candidate) => candidate.epdAfter),
  );
  return candidates.map((candidate, index) => {
    const evaluation = evaluations[index];
    return { ...candidate, evaluation, evaluationPending: !evaluation && evaluator.isPending(candidate.epdAfter) };
  });
}

function worthEvaluating(candidate: CandidateMove): boolean {
  return (
    candidate.inRepertoire ||
    candidate.games >= EVALUATE_MIN_GAMES ||
    candidate.moveProbability >= EVALUATE_MIN_SHARE ||
    candidate.masterShare >= EVALUATE_MIN_SHARE
  );
}

function explorerOpening(sources: PositionSources): OpeningName | undefined {
  const source = [sources.lichess, sources.masters].find((position) => position?.openingName !== undefined);
  return source?.openingName === undefined ? undefined : { name: source.openingName, eco: source.eco ?? '' };
}
