import type { Epd } from '@chessbook/domain/chess/epd';
import { totalGames } from '@chessbook/domain/explorer/results';
import { RepertoireNotFound } from '../repertoire/errors';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { Result } from 'better-result';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { ratingBandFor, type RatingBand } from '../explorer/rating-band';
import { buildPracticeGraph, type MoveProbabilities, type PracticeGraph } from '../practice/practice-graph';
import type { SrsCard } from '../practice/srs-card';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import type { SrsCardRepository } from '../../infrastructure/repositories/sqlite-srs-card-repository';

/** Repertoires a session practices, with their SRS cards by move id. */
export interface PracticeScope {
  readonly repertoires: readonly Repertoire[];
  readonly graphs: readonly PracticeGraph[];
  readonly cards: ReadonlyMap<string, SrsCard>;
}

export interface PracticeScopeLoader {
  /**
   * Builds the practice graphs of one repertoire (or every repertoire when undefined). Opponent move probabilities
   * come from cached explorer data only (never the network); uncached positions split evenly.
   */
  load(repertoireId: RepertoireId | undefined): Promise<Result<PracticeScope, RepertoireNotFound>>;
}

export function createPracticeScopeLoader(deps: {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly cards: SrsCardRepository;
  readonly settings: SettingsRepository;
  readonly explorer: ExplorerClient;
}): PracticeScopeLoader {
  return {
    load: (repertoireId) =>
      Result.gen(async function* () {
        const repertoires = yield* await findRepertoires(deps.repertoires, repertoireId);
        const band = ratingBandFor(settingsOrDefaults(await deps.settings.get()));
        const graphs = await Promise.all(
          repertoires.map(async (repertoire) => {
            const moves = await deps.moves.listByRepertoire(repertoire.id);
            return buildPracticeGraph(repertoire, moves, await probabilities(deps.explorer, band, moves));
          }),
        );
        const cards = new Map((await deps.cards.listAll()).map((card) => [card.moveId, card]));
        return Result.ok({ repertoires, graphs, cards });
      }),
  };
}

async function findRepertoires(
  repository: RepertoireRepository,
  repertoireId: RepertoireId | undefined,
): Promise<Result<Repertoire[], RepertoireNotFound>> {
  if (repertoireId === undefined) return Result.ok(await repository.list());
  const repertoire = await repository.findById(repertoireId);
  if (!repertoire) {
    return Result.err(new RepertoireNotFound({ id: repertoireId, message: `Repertoire ${repertoireId} not found` }));
  }
  return Result.ok([repertoire]);
}

async function probabilities(
  explorer: ExplorerClient,
  band: RatingBand,
  moves: readonly RepertoireMove[],
): Promise<MoveProbabilities> {
  const epds = [...new Set(moves.filter((move) => !move.mine).map((move) => move.epd))];
  const entries = await Promise.all(
    epds.map(async (epd) => [epd, await explorer.lichess(epd, band, { cacheOnly: true })] as const),
  );
  return new Map(
    entries.flatMap(([epd, position]) => {
      const shares = position && moveShares(position);
      return shares ? [[epd as Epd, shares]] : [];
    }),
  );
}

function moveShares(position: ExplorerPosition): Map<string, number> | undefined {
  const total = totalGames(position.results) || position.moves.reduce((sum, move) => sum + totalGames(move.results), 0);
  if (total === 0) return undefined;
  return new Map(position.moves.map((move) => [move.uci, totalGames(move.results) / total]));
}
