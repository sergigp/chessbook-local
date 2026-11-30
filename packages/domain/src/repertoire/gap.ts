import { z } from 'zod';
import { Epd } from '../chess/epd';
import { Line } from '../chess/line';
import { San } from '../chess/san';

/** A needed position where it is the repertoire side's turn and no move is saved. */
export const Gap = z.object({
  epd: Epd,
  line: Line,
  sanLine: z.array(San),
  incidence: z.number().min(0).max(1),
  openingName: z.string().optional(),
});
export type Gap = z.infer<typeof Gap>;
