import { z } from 'zod';
import { Epd } from '../chess/epd';
import { San } from '../chess/san';
import { Uci } from '../chess/uci';
import { MoveSource } from './move-source';
import { RepertoireId } from './repertoire-id';

/** An edge of the repertoire tree. `mine` = played by the repertoire side (gets an SRS card); else a walked reply. */
export const RepertoireMove = z.object({
  id: z.string().min(1),
  repertoireId: RepertoireId,
  epd: Epd,
  uci: Uci,
  san: San,
  epdAfter: Epd,
  mine: z.boolean(),
  source: MoveSource,
  disabled: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type RepertoireMove = z.infer<typeof RepertoireMove>;

export function withDisabled(move: RepertoireMove, disabled: boolean): RepertoireMove {
  return { ...move, disabled };
}
