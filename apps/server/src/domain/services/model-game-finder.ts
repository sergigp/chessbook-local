import { Result } from 'better-result';
import type { Line } from '@chessbook/domain/chess/line';
import { ModelGameNotFound, ModelGameUnavailable } from '../explorer/errors';
import type { ModelGame } from '@chessbook/domain/explorer/model-game';
import type { IllegalLine } from '../repertoire/errors';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import { walkLine } from '../explorer/line-walk';
import { modelGameFromPgn, modelGameFromTopGame } from '../explorer/model-game-mapping';
import type { TimeBudget } from '../../infrastructure/shared/time-budget';

export interface ModelGameFinderDeps {
  readonly explorer: ExplorerClient;
  /** How long a request waits for the network before answering with what is cached. */
  readonly budget: TimeBudget;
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
  return {
    list: (line) =>
      Result.gen(async function* () {
        const walked = yield* walkLine(line);
        const masters =
          (await deps.budget.within(deps.explorer.masters(walked.epd))) ??
          (await deps.explorer.masters(walked.epd, { cacheOnly: true }));
        return Result.ok((masters?.topGames ?? []).map(modelGameFromTopGame));
      }),
    find: async (id) => {
      const answer = await deps.budget.within(deps.explorer.masterGamePgn(id));
      if (!answer) return Result.err(new ModelGameUnavailable({ id, message: 'Model game is unavailable' }));
      if (answer.kind === 'unknown') return Result.err(new ModelGameNotFound({ id, message: 'Model game not found' }));
      return Result.ok(modelGameFromPgn(id, answer.pgn));
    },
  };
}
