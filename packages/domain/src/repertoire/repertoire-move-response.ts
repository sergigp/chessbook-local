import { z } from 'zod';
import { Epd } from '../chess/epd';
import { San } from '../chess/san';
import { Uci } from '../chess/uci';
import { MoveSource } from './move-source';

/** A saved move of a repertoire, after enabling or disabling it. */
export const RepertoireMoveResponse = z.object({
  epd: Epd,
  uci: Uci,
  san: San,
  epdAfter: Epd,
  mine: z.boolean(),
  source: MoveSource,
  disabled: z.boolean(),
});
export type RepertoireMoveResponse = z.infer<typeof RepertoireMoveResponse>;
