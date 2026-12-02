import { Result } from 'better-result';
import type { Line } from '@chessbook/domain/chess/line';
import { ModelGameNotFound, ModelGameUnavailable } from '@chessbook/domain/explorer/errors';
import type { ModelGame } from '@chessbook/domain/explorer/model-game';
import type { IllegalLine } from '@chessbook/domain/repertoire/errors';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import { walkLine } from '../explorer/line-walk';
import { modelGameFromPgn, modelGameFromTopGame } from '../explorer/model-game-mapping';
import { NETWORK_BUDGET_MS, withinBudget } from '../shared/time-budget';

export interface ModelGameFinderDeps {
  readonly explorer: ExplorerClient;
  readonly networkBudgetMs?: number | undefined;
}

export interface ModelGameFinder {
  /**
   * Master games that went through the position reached by `line` (masters explorer top games). Past the network
   * budget the list comes from the cache (empty when not cached) while the fetch keeps running.
   */
  list(line: Line): Promise<Result<ModelGame[], IllegalLine>>;
  /** One master game with its PGN; unavailable when the PGN cannot be fetched within the network budget. */
  find(id: string): Promise<Result<ModelGame, ModelGameNotFound | ModelGameUnavailable>>;
}

export function createModelGameFinder(deps: ModelGameFinderDeps): ModelGameFinder {
  const budget = deps.networkBudgetMs ?? NETWORK_BUDGET_MS;
  return {
    list: (line) =>
      Result.gen(async function* () {
        const walked = yield* walkLine(line);
        const masters =
          (await withinBudget(deps.explorer.masters(walked.epd), budget)) ??
          (await deps.explorer.masters(walked.epd, { cacheOnly: true }));
        return Result.ok((masters?.topGames ?? []).map(modelGameFromTopGame));
      }),
    find: async (id) => {
      const pgn = await withinBudget(deps.explorer.masterGamePgn(id), budget);
      if (pgn === null) return Result.err(new ModelGameNotFound({ id, message: 'Model game not found' }));
      if (pgn === undefined) return Result.err(new ModelGameUnavailable({ id, message: 'Model game is unavailable' }));
      return Result.ok(modelGameFromPgn(id, pgn));
    },
  };
}
