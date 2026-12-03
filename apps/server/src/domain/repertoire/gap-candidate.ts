import { z } from 'zod';
import { Epd } from '@chessbook/domain/chess/epd';
import { Line } from '@chessbook/domain/chess/line';

/** A position of the repertoire side that needs a move and has none. */
export const GapCandidate = z.object({
  epd: Epd,
  line: Line,
  incidence: z.number().min(0),
});
export type GapCandidate = z.infer<typeof GapCandidate>;
