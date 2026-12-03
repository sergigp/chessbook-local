import { z } from 'zod';
import { Line } from '@chessbook/domain/chess/line';

export const PositionIncidence = z.object({
  /** probability of reaching the position, summed over every path */
  incidence: z.number().min(0),
  /** highest-incidence path reaching it */
  line: Line,
});
export type PositionIncidence = z.infer<typeof PositionIncidence>;
