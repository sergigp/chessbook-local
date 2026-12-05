import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { RepertoireNotFound } from '../repertoire/errors';
import type { Gap } from '@chessbook/domain/repertoire/gap';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { ratingBandFor, type RatingBand } from '../explorer/rating-band';
import { analysisVersion } from '../repertoire/analysis-version';
import { analyseRepertoire, type RepertoireAnalysis } from '../repertoire/repertoire-analysis';
import { buildRepertoireGraph, type RepertoireGraph } from '../repertoire/repertoire-graph';
import type { CoverageCacheRepository } from '../../infrastructure/repositories/sqlite-coverage-cache-repository';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import { describeGap } from '../repertoire/gap-description';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { Clock } from '../../infrastructure/shared/clock';
import type { Evaluator } from './evaluator';
import type { Side } from '@chessbook/domain/chess/side';
import { isWinningFor } from '../repertoire/line-end';
import { findRepertoire } from '../repertoire/repertoire-lookup';

/** Band explorer lookup used by an analysis; undefined when the data is unavailable. */
export type ExplorerLookup = (epd: Epd, band: RatingBand) => Promise<ExplorerPosition | undefined>;

/** A repertoire together with its current analysis. */
export interface AnalysedRepertoire {
  readonly repertoire: Repertoire;
  readonly moves: readonly RepertoireMove[];
  readonly graph: RepertoireGraph;
  readonly threshold: number;
  readonly band: RatingBand;
  readonly winningThreshold: number;
  readonly analysis: RepertoireAnalysis;
  /** explorer data still missing or being fetched in the background */
  readonly updating: boolean;
}

export const DEFAULT_GAP_LIMIT = 20;

export interface CoverageCalculatorDeps {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly settings: SettingsRepository;
  readonly cache: CoverageCacheRepository;
  readonly explorer: ExplorerClient;
  readonly openings: OpeningBook;
  readonly evaluator: Evaluator;
  readonly clock: Clock;
}

type AnalysisSubject = Omit<AnalysedRepertoire, 'analysis' | 'updating'> & { readonly version: string };

export interface CoverageCalculator {
  /**
   * Incidence, gaps and coverage (PLAN §5.2). Memoised per analysis version; by default explorer lookups are
   * cache-only and missing positions are prefetched in the background (`updating`). A custom `lookup` (autofill)
   * may hit the network. Stored evaluations (cache-only) end lines at winning positions; positions walked without one
   * are evaluated in the background, and the memoised analysis is recomputed once one of them has an evaluation.
   */
  analyse(repertoire: Repertoire, lookup?: ExplorerLookup): Promise<AnalysedRepertoire>;
  /** Biggest gaps first, with SAN line and opening name. */
  gaps(id: RepertoireId, limit: number): Promise<Result<Gap[], RepertoireNotFound>>;
}

export function createCoverageCalculator(deps: CoverageCalculatorDeps): CoverageCalculator {
  const analyse: CoverageCalculator['analyse'] = async (repertoire, lookup) => {
    const subject = await analysisSubject(deps, repertoire);
    const cached = await deps.cache.find(repertoire.id);
    if (cached?.version === subject.version) {
      if (await evaluationsUnchanged(deps.evaluator, cached.analysis, subject.graph.side, subject.winningThreshold)) {
        deps.evaluator.prefetch(cached.analysis.unevaluated ?? []);
        return { ...subject, analysis: cached.analysis, updating: false };
      }
    }
    const analysis = await computeAnalysis(deps, subject, lookup);
    deps.evaluator.prefetch(analysis.unevaluated ?? []);
    if (analysis.complete) await cacheAnalysis(deps, subject, analysis);
    return { ...subject, analysis, updating: !analysis.complete || deps.explorer.pendingCount() > 0 };
  };

  return {
    analyse,
    gaps: (id, limit) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const { analysis } = await analyse(repertoire);
        const openingAlong = (epds: readonly Epd[]) => deps.openings.nameAlong(epds)?.name;
        return Result.ok(analysis.gaps.slice(0, limit).map((gap) => describeGap(gap, openingAlong)));
      }),
  };
}

/** What an analysis is computed from, and the version that identifies it. */
async function analysisSubject(deps: CoverageCalculatorDeps, repertoire: Repertoire): Promise<AnalysisSubject> {
  const settings = settingsOrDefaults(await deps.settings.get());
  const threshold = repertoire.coverageThreshold ?? settings.coverageThreshold;
  const band = ratingBandFor(settings);
  const moves = await deps.moves.listByRepertoire(repertoire.id);
  const graph = buildRepertoireGraph(repertoire.side, moves);
  const { winningThreshold } = settings;
  const version = analysisVersion(moves, threshold, band.key, winningThreshold);
  return { repertoire, moves, graph, threshold, band, winningThreshold, version };
}

/** Analyses with `lookup`, or with cached explorer data only while prefetching what is missing. */
async function computeAnalysis(
  deps: CoverageCalculatorDeps,
  { graph, threshold, band, winningThreshold }: AnalysisSubject,
  lookup: ExplorerLookup | undefined,
): Promise<RepertoireAnalysis> {
  const cacheOnly: ExplorerLookup = (epd) => deps.explorer.lichess(epd, band, { cacheOnly: true });
  const { analysis, unavailable } = await analyseWithLookups(
    graph,
    { threshold, winningThreshold },
    (epd) => (lookup ?? cacheOnly)(epd, band),
    (epd) => deps.evaluator.evaluate(epd, { cacheOnly: true }),
  );
  if (!lookup) deps.explorer.prefetch(unavailable.map((epd) => ({ source: 'lichess', epd, band })));
  return analysis;
}

async function cacheAnalysis(
  deps: CoverageCalculatorDeps,
  { repertoire, version }: AnalysisSubject,
  analysis: RepertoireAnalysis,
): Promise<void> {
  await deps.cache.save({ repertoireId: repertoire.id, version, analysis, computedAt: deps.clock.now().toISOString() });
}

/**
 * Re-runs the pure analysis, looking up the explorer positions and the stored evaluations it reaches, until nothing
 * new is missing.
 */
async function analyseWithLookups(
  graph: RepertoireGraph,
  { threshold, winningThreshold }: { readonly threshold: number; readonly winningThreshold: number },
  explorerLookup: (epd: Epd) => Promise<ExplorerPosition | undefined>,
  evaluationLookup: (epd: Epd) => Promise<Evaluation | undefined>,
): Promise<{ analysis: RepertoireAnalysis; unavailable: Epd[] }> {
  const snapshot = new Map<Epd, ExplorerPosition | undefined>();
  const evaluations = new Map<Epd, Evaluation | undefined>();
  for (;;) {
    const { analysis, missing, missingEvaluations } = analyseRepertoire(graph, threshold, snapshot, {
      evaluations,
      winningThreshold,
    });
    if (missing.length === 0 && missingEvaluations.length === 0) {
      const unavailable = [...snapshot].filter(([, position]) => position === undefined).map(([epd]) => epd);
      return { analysis, unavailable };
    }
    for (const epd of missing) snapshot.set(epd, await explorerLookup(epd));
    for (const epd of missingEvaluations) evaluations.set(epd, await evaluationLookup(epd));
  }
}

/**
 * The stored evaluations still match a cached analysis: none of the positions it walked without one has one yet, and
 * each position it walked with one still ends its line exactly when it did.
 */
async function evaluationsUnchanged(
  evaluator: Evaluator,
  analysis: RepertoireAnalysis,
  side: Side,
  winningThreshold: number,
): Promise<boolean> {
  const lookup = (epds: readonly Epd[]) => Promise.all(epds.map((epd) => evaluator.evaluate(epd, { cacheOnly: true })));
  const evaluated = analysis.evaluated ?? [];
  const lineEnds = new Set(analysis.lineEnds ?? []);
  const [unevaluated, current] = await Promise.all([lookup(analysis.unevaluated ?? []), lookup(evaluated)]);
  const endsLine = (evaluation: Evaluation | undefined) =>
    evaluation !== undefined && isWinningFor(evaluation, side, winningThreshold);
  return (
    unevaluated.every((evaluation) => evaluation === undefined) &&
    evaluated.every((epd, index) => endsLine(current[index]) === lineEnds.has(epd))
  );
}
