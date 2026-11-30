import { z } from 'zod';
import { Line } from '../chess/line';
import { San } from '../chess/san';
import { Side } from '../chess/side';

export const OpeningPerformance = z.object({
  side: Side,
  line: Line,
  sanLine: z.array(San),
  name: z.string().optional(),
  games: z.number().int(),
  wins: z.number().int(),
  draws: z.number().int(),
  losses: z.number().int(),
  /** 0..1 */
  score: z.number(),
});
export type OpeningPerformance = z.infer<typeof OpeningPerformance>;
