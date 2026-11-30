import { z } from 'zod';
import { San } from '../chess/san';
import { Uci } from '../chess/uci';

/** Level 1: opening name + note. Level 2: the move itself (arrow). */
export const Hint = z.object({
  level: z.number().int().min(1).max(2),
  openingName: z.string().optional(),
  note: z.string().optional(),
  uci: Uci.optional(),
  san: San.optional(),
});
export type Hint = z.infer<typeof Hint>;
