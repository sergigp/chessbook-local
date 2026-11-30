import { z } from 'zod';
import { Epd } from '../chess/epd';
import { San } from '../chess/san';
import { Uci } from '../chess/uci';
import { MoveSource } from '../repertoire/move-source';

export const SavedMove = z.object({
  uci: Uci,
  san: San,
  epdAfter: Epd,
  mine: z.boolean(),
  source: MoveSource,
  disabled: z.boolean(),
  note: z.string().optional(),
});
export type SavedMove = z.infer<typeof SavedMove>;
