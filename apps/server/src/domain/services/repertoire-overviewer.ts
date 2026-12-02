import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { RepertoireNotFound } from '@chessbook/domain/repertoire/errors';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { RepertoireOverview } from '@chessbook/domain/repertoire/repertoire-overview';
import type { RepertoireStats } from '@chessbook/domain/repertoire/repertoire-stats';
import type { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import { moveCharacteristics } from '../repertoire/move-characteristics';
import { moveKey } from '../repertoire/repertoire-analysis';
import { repertoireProgress } from '../repertoire/repertoire-progress';
import { repertoireStatistics, type WeightedMove } from '../repertoire/repertoire-statistics';
import type { Evaluator } from '../../infrastructure/repositories/cloud-eval-evaluator';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { SrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { AnalysedRepertoire, CoverageCalculator } from './coverage-calculator';
import { findRepertoire } from './repertoire-finder';

export interface RepertoireOverviewer {
  /** Every repertoire with coverage (memoised analysis), mastery, saved and due counts. */
  summaries(): Promise<RepertoireSummary[]>;
  /** Coverage, mastery, counts, biggest gap and stats; `updating` while explorer/engine data is being fetched. */
  overview(id: RepertoireId): Promise<Result<RepertoireOverview, RepertoireNotFound>>;
}

export function createRepertoireOverviewer(deps: {
  readonly repertoires: RepertoireRepository;
  readonly cards: SrsCardRepository;
  readonly coverage: CoverageCalculator;
  readonly explorer: ExplorerClient;
  readonly evaluator: Evaluator;
  readonly clock: Clock;
}): RepertoireOverviewer {
  const progressOf = async (analysed: AnalysedRepertoire) =>
    repertoireProgress(
      analysed.moves,
      await deps.cards.listByRepertoire(analysed.repertoire.id),
      analysed.analysis.moveIncidence,
      deps.clock.now(),
    );

  return {
    summaries: async () => {
      const repertoires = await deps.repertoires.list();
      return Promise.all(
        repertoires.map(async (repertoire) => {
          const analysed = await deps.coverage.analyse(repertoire);
          const progress = await progressOf(analysed);
          return {
            id: repertoire.id,
            name: repertoire.name,
            side: repertoire.side,
            coverage: analysed.analysis.coverage,
            mastery: progress.mastery,
            savedCount: progress.savedCount,
            dueCount: progress.dueCount,
          };
        }),
      );
    },
    overview: (id) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const analysed = await deps.coverage.analyse(repertoire);
        const progress = await progressOf(analysed);
        const stats = await statsOf(deps, analysed);
        const biggestGap = analysed.analysis.gaps[0];
        return Result.ok({
          id: repertoire.id,
          name: repertoire.name,
          side: repertoire.side,
          threshold: analysed.threshold,
          ownThreshold: repertoire.coverageThreshold,
          coverage: analysed.analysis.coverage,
          ...progress,
          biggestGap: biggestGap && deps.coverage.describeGap(biggestGap),
          stats,
          updating: analysed.updating || deps.explorer.pendingCount() > 0 || deps.evaluator.pendingCount() > 0,
        });
      }),
  };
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
