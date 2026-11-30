import { z } from 'zod';
import { Uci } from '../chess/uci';

/** Engine evaluation from White's point of view. Exactly one of cp / mate is set. */
export const Evaluation = z.object({
  cp: z.number().int().optional(),
  mate: z.number().int().optional(),
  depth: z.number().int().min(0),
  bestUci: Uci.optional(),
  source: z.enum(['cloud', 'local', 'browser']),
});
export type Evaluation = z.infer<typeof Evaluation>;

/** Centipawns from White's view, mate mapped to ±10000 − plies. */
export function evaluationCp(evaluation: Evaluation): number {
  if (evaluation.mate !== undefined) {
    return evaluation.mate > 0 ? 10000 - evaluation.mate : -10000 - evaluation.mate;
  }
  return evaluation.cp ?? 0;
}
