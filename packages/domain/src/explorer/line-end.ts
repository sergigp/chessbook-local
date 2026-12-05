import { z } from 'zod';
import { Evaluation } from './evaluation';
import { PositionAssessment } from './position-assessment';

/** First position of a report's line winning for the repertoire side by at least the winning threshold. */
export const LineEnd = z.object({
  /** moves from the start position to it (the report's line length when it is the reported position) */
  ply: z.number().int().min(0),
  /** its stored evaluation, White's point of view */
  evaluation: Evaluation,
  /** only when it is the reported position */
  assessment: PositionAssessment.optional(),
});
export type LineEnd = z.infer<typeof LineEnd>;
