import { Result } from 'better-result';
import type { Line } from '@chessbook/domain/chess/line';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { IllegalLine } from '@chessbook/domain/repertoire/errors';
import type { Evaluator } from '../../infrastructure/repositories/cloud-eval-evaluator';
import { walkLine } from '../explorer/line-walk';

export interface PositionEvaluation {
  readonly evaluation?: Evaluation | undefined;
  /** not known yet but being computed; ask again shortly */
  readonly pending: boolean;
}

export interface EvaluationFinder {
  /** Cached evaluation of the position reached by `line`; a miss is queued and reported as pending. */
  find(line: Line): Promise<Result<PositionEvaluation, IllegalLine>>;
}

export function createEvaluationFinder(evaluator: Evaluator): EvaluationFinder {
  return {
    find: (line) =>
      Result.gen(async function* () {
        const { epd } = yield* walkLine(line);
        const evaluation = await evaluator.evaluate(epd, { cacheOnly: true });
        if (evaluation) return Result.ok({ evaluation, pending: false });
        evaluator.prefetch([epd]);
        return Result.ok({ evaluation: undefined, pending: evaluator.isPending(epd) });
      }),
  };
}
