import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import { toEpd, toStandardUci } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { IllegalMove, IllegalPosition } from '@chessbook/domain/explorer/errors';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { Evaluator } from '../../infrastructure/repositories/cloud-eval-evaluator';

export interface EvaluationRecorder {
  /**
   * Stores an evaluation computed in the browser unless a deeper one is already cached. Answers the evaluation now
   * cached for the (normalised) position. A best move must be legal in the position and is stored in standard UCI.
   */
  record(epd: Epd, evaluation: Omit<Evaluation, 'source'>): Promise<Result<Evaluation, IllegalPosition | IllegalMove>>;
}

export function createEvaluationRecorder(evaluator: Evaluator): EvaluationRecorder {
  return {
    record: (epd, evaluation) =>
      Result.gen(async function* () {
        const position = yield* normalise(epd);
        const bestUci = evaluation.bestUci === undefined ? undefined : yield* standardUci(position, evaluation.bestUci);
        const current = await evaluator.evaluate(position, { cacheOnly: true });
        if (current && current.depth >= evaluation.depth) return Result.ok(current);
        const browser: Evaluation = { ...evaluation, ...(bestUci && { bestUci }), source: 'browser' };
        await evaluator.save(position, browser);
        return Result.ok(browser);
      }),
  };
}

function normalise(epd: Epd): Result<Epd, IllegalPosition> {
  const position = toEpd(epd);
  return position ? Result.ok(position) : Result.err(new IllegalPosition({ epd, message: 'Illegal position' }));
}

function standardUci(epd: Epd, uci: string): Result<Uci, IllegalMove> {
  const standard = toStandardUci(epd, uci);
  return standard ? Result.ok(standard) : Result.err(new IllegalMove({ epd, uci, message: 'Illegal move' }));
}
