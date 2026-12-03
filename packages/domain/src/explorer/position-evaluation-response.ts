import { z } from 'zod';
import { Evaluation } from './evaluation';

export const PositionEvaluationResponse = z.object({
  /** absent while unknown */
  evaluation: Evaluation.optional(),
  /** not known yet but being computed; ask again shortly */
  pending: z.boolean(),
});
export type PositionEvaluationResponse = z.infer<typeof PositionEvaluationResponse>;
