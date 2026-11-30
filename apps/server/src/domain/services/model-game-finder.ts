import { Result } from 'better-result';
import type { Line } from '@chessbook/domain/chess/line';
import { ModelGameNotFound } from '@chessbook/domain/explorer/errors';
import type { ModelGame } from '@chessbook/domain/explorer/model-game';
import type { IllegalLine } from '@chessbook/domain/repertoire/errors';
import type { ExplorerClient } from '../../infrastructure/repositories/lichess-explorer-client';
import { walkLine } from '../explorer/line-walk';
import { modelGameFromPgn, modelGameFromTopGame } from '../explorer/model-game-mapping';

export interface ModelGameFinder {
  /** Master games that went through the position reached by `line` (masters explorer top games). */
  list(line: Line): Promise<Result<ModelGame[], IllegalLine>>;
  /** One master game with its PGN. */
  find(id: string): Promise<Result<ModelGame, ModelGameNotFound>>;
}

export function createModelGameFinder(explorer: ExplorerClient): ModelGameFinder {
  return {
    list: (line) =>
      Result.gen(async function* () {
        const walked = yield* walkLine(line);
        const masters = await explorer.masters(walked.epd);
        return Result.ok((masters?.topGames ?? []).map(modelGameFromTopGame));
      }),
    find: async (id) => {
      const pgn = await explorer.masterGamePgn(id);
      return pgn === undefined
        ? Result.err(new ModelGameNotFound({ id, message: 'Model game not found' }))
        : Result.ok(modelGameFromPgn(id, pgn));
    },
  };
}
