import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import { playLine } from '@chessbook/domain/chess/position';
import type { RepertoireNotFound } from '../repertoire/errors';
import type { Gap } from '@chessbook/domain/repertoire/gap';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { ratingBandFor, type RatingBand } from '../explorer/rating-band';
import { analysisVersion } from '../repertoire/analysis-version';
import { analyseRepertoire, type RepertoireAnalysis, type ExplorerSnapshot } from '../repertoire/repertoire-analysis';
import { buildRepertoireGraph, type RepertoireGraph } from '../repertoire/repertoire-graph';
import type { CoverageCacheRepository } from '../../infrastructure/repositories/sqlite-coverage-cache-repository';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { GapCandidate } from '../repertoire/gap-candidate';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { Clock } from '../../infrastructure/shared/clock';
import { findRepertoire } from './repertoire-finder';

/** Band explorer lookup used by an analysis; undefined when the data is unavailable. */
export type ExplorerLookup = (epd: Epd, band: RatingBand) => Promise<ExplorerPosition | undefined>;

/** A repertoire together with its current analysis. */
export interface AnalysedRepertoire {
  readonly repertoire: Repertoire;
  readonly moves: readonly RepertoireMove[];
  readonly graph: RepertoireGraph;
  readonly threshold: number;
  readonly band: RatingBand;
  readonly analysis: RepertoireAnalysis;
  /** explorer data still missing or being fetched in the background */
  readonly updating: boolean;
}

export const DEFAULT_GAP_LIMIT = 20;

export interface CoverageCalculator {
  /**
   * Incidence, gaps and coverage (PLAN §5.2). Memoised per analysis version; by default explorer lookups are
   * cache-only and missing positions are prefetched in the background (`updating`). A custom `lookup` (autofill)
   * may hit the network.
   */
  analyse(repertoire: Repertoire, lookup?: ExplorerLookup): Promise<AnalysedRepertoire>;
  /** Biggest gaps first, with SAN line and opening name. */
  gaps(id: RepertoireId, limit: number): Promise<Result<Gap[], RepertoireNotFound>>;
  describeGap(gap: GapCandidate): Gap;
}

export function createCoverageCalculator(deps: {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly settings: SettingsRepository;
  readonly cache: CoverageCacheRepository;
  readonly explorer: ExplorerClient;
  readonly openings: OpeningBook;
  readonly clock: Clock;
}): CoverageCalculator {
  const cacheOnly: ExplorerLookup = (epd, band) => deps.explorer.lichess(epd, band, { cacheOnly: true });

  const describeGap = (gap: GapCandidate): Gap => {
    const played = playLine(gap.line) ?? [];
    return {
      epd: gap.epd,
      line: [...gap.line],
      sanLine: played.map((move) => move.san),
      incidence: gap.incidence,
      openingName: deps.openings.nameAlong(played.map((move) => move.epdAfter))?.name,
    };
  };

  const analyse: CoverageCalculator['analyse'] = async (repertoire, lookup) => {
    const settings = settingsOrDefaults(await deps.settings.get());
    const threshold = repertoire.coverageThreshold ?? settings.coverageThreshold;
    const band = ratingBandFor(settings);
    const moves = await deps.moves.listByRepertoire(repertoire.id);
    const graph = buildRepertoireGraph(repertoire.side, moves);
    const version = analysisVersion(moves, threshold, band.key);
    const base = { repertoire, moves, graph, threshold, band };
    const cached = await deps.cache.find(repertoire.id);
    if (cached?.version === version) return { ...base, analysis: cached.analysis, updating: false };
    const { analysis, unavailable } = await analyseWithLookups(graph, threshold, (epd) =>
      (lookup ?? cacheOnly)(epd, band),
    );
    if (!lookup) deps.explorer.prefetch(unavailable.map((epd) => ({ source: 'lichess', epd, band })));
    if (analysis.complete) {
      await deps.cache.save({
        repertoireId: repertoire.id,
        version,
        analysis,
        computedAt: deps.clock.now().toISOString(),
      });
    }
    return { ...base, analysis, updating: !analysis.complete || deps.explorer.pendingCount() > 0 };
  };

  return {
    analyse,
    describeGap,
    gaps: (id, limit) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const { analysis } = await analyse(repertoire);
        return Result.ok(analysis.gaps.slice(0, limit).map(describeGap));
      }),
  };
}

/** Re-runs the pure analysis, looking up the explorer positions it reaches, until nothing new is missing. */
async function analyseWithLookups(
  graph: RepertoireGraph,
  threshold: number,
  lookup: (epd: Epd) => Promise<ExplorerPosition | undefined>,
): Promise<{ analysis: RepertoireAnalysis; unavailable: Epd[] }> {
  const snapshot = new Map<Epd, ExplorerPosition | undefined>();
  for (;;) {
    const { analysis, missing } = analyseRepertoire(graph, threshold, snapshot as ExplorerSnapshot);
    if (missing.length === 0) {
      const unavailable = [...snapshot].filter(([, position]) => position === undefined).map(([epd]) => epd);
      return { analysis, unavailable };
    }
    for (const epd of missing) snapshot.set(epd, await lookup(epd));
  }
}
