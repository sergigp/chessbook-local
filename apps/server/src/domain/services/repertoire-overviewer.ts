import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { RepertoireNotFound } from '../repertoire/errors';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { RepertoireOverview } from '@chessbook/domain/repertoire/repertoire-overview';
import type { RepertoireStats } from '@chessbook/domain/repertoire/repertoire-stats';
import type { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import { moveCharacteristics } from '../repertoire/move-characteristics';
import { moveKey } from '../repertoire/repertoire-analysis';
import { describeGap } from '../repertoire/gap-description';
import { repertoireProgress, type RepertoireProgress } from '../repertoire/repertoire-progress';
import { repertoireStatistics, type WeightedMove } from '../repertoire/repertoire-statistics';
import type { Evaluator } from '../../infrastructure/repositories/cloud-eval-evaluator';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { SrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { Clock } from '../../infrastructure/shared/clock';
import type { AnalysedRepertoire, CoverageCalculator } from './coverage-calculator';
import { findRepertoire } from '../repertoire/repertoire-lookup';

export interface RepertoireOverviewer {
  /** Every repertoire with coverage (memoised analysis), mastery, saved and due counts. */
  summaries(): Promise<RepertoireSummary[]>;
  /** Coverage, mastery, counts, biggest gap and stats; `updating` while explorer/engine data is being fetched. */
  overview(id: RepertoireId): Promise<Result<RepertoireOverview, RepertoireNotFound>>;
}

export interface RepertoireOverviewerDeps {
  readonly repertoires: RepertoireRepository;
  readonly cards: SrsCardRepository;
  readonly coverage: CoverageCalculator;
  readonly explorer: ExplorerClient;
  readonly evaluator: Evaluator;
  readonly openings: OpeningBook;
  readonly clock: Clock;
}

export function createRepertoireOverviewer(deps: RepertoireOverviewerDeps): RepertoireOverviewer {
  return {
    summaries: async () => {
      const repertoires = await deps.repertoires.list();
      return Promise.all(
        repertoires.map(async (repertoire) => summaryOf(deps, await deps.coverage.analyse(repertoire))),
      );
    },
    overview: (id) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const analysed = await deps.coverage.analyse(repertoire);
        return Result.ok(overviewOf(deps, analysed, await progressOf(deps, analysed), await statsOf(deps, analysed)));
      }),
  };
}

async function summaryOf(deps: RepertoireOverviewerDeps, analysed: AnalysedRepertoire): Promise<RepertoireSummary> {
  const { repertoire, analysis } = analysed;
  const { mastery, savedCount, dueCount } = await progressOf(deps, analysed);
  return {
    id: repertoire.id,
    name: repertoire.name,
    side: repertoire.side,
    coverage: analysis.coverage,
    mastery,
    savedCount,
    dueCount,
  };
}

function overviewOf(
  deps: RepertoireOverviewerDeps,
  { repertoire, analysis, threshold, updating }: AnalysedRepertoire,
  progress: RepertoireProgress,
  stats: RepertoireStats | undefined,
): RepertoireOverview {
  const biggestGap = analysis.gaps[0];
  return {
    id: repertoire.id,
    name: repertoire.name,
    side: repertoire.side,
    threshold,
    ownThreshold: repertoire.coverageThreshold,
    coverage: analysis.coverage,
    ...progress,
    biggestGap: biggestGap && describeGap(biggestGap, (epds) => deps.openings.nameAlong(epds)?.name),
    stats,
    updating: updating || deps.explorer.pendingCount() > 0 || deps.evaluator.pendingCount() > 0,
  };
}

async function progressOf(deps: RepertoireOverviewerDeps, analysed: AnalysedRepertoire): Promise<RepertoireProgress> {
  const cards = await deps.cards.listByRepertoire(analysed.repertoire.id);
  return repertoireProgress(analysed.moves, cards, analysed.analysis.moveIncidence, deps.clock.now());
}

/** Cache-only stats over reachable enabled own moves; missing explorer/engine data is prefetched. */
async function statsOf(
  deps: { readonly explorer: ExplorerClient; readonly evaluator: Evaluator },
  analysed: AnalysedRepertoire,
): Promise<RepertoireStats | undefined> {
  const { analysis, band } = analysed;
  const own = analysed.moves.filter(
    (move) => move.mine && !move.disabled && analysis.moveIncidence[moveKey(move.epd, move.uci)] !== undefined,
  );
  const positions = [...new Set(own.map((move) => move.epd))];
  const weighted = await Promise.all(
    positions.map(async (epd) => {
      const moves = own.filter((move) => move.epd === epd);
      const bandData = await deps.explorer.lichess(epd, band, { cacheOnly: true });
      const masters = await deps.explorer.masters(epd, { cacheOnly: true });
      const evaluations = await knownEvaluations(deps.evaluator, epd, moves);
      if (!bandData) deps.explorer.prefetch([{ source: 'lichess', epd, band }]);
      if (!masters) deps.explorer.prefetch([{ source: 'masters', epd }]);
      if (!bandData) return [];
      const characteristics = moveCharacteristics(epd, bandData, masters, evaluations);
      return moves.flatMap((move): WeightedMove[] => {
        const found = characteristics.find((candidate) => candidate.uci === move.uci);
        const incidence = analysis.moveIncidence[moveKey(move.epd, move.uci)] ?? 0;
        return found ? [{ incidence, characteristics: found }] : [];
      });
    }),
  );
  return repertoireStatistics(weighted.flat());
}

async function knownEvaluations(evaluator: Evaluator, epd: Epd, moves: readonly RepertoireMove[]) {
  const before = await evaluator.evaluate(epd, { cacheOnly: true });
  const after = new Map<Epd, Evaluation | undefined>(
    await Promise.all(
      moves.map(async (move) => [move.epdAfter, await evaluator.evaluate(move.epdAfter, { cacheOnly: true })] as const),
    ),
  );
  const unknown = [...(before ? [] : [epd]), ...[...after].filter(([, value]) => !value).map(([key]) => key)];
  if (unknown.length > 0) evaluator.prefetch(unknown);
  return { before, after };
}
