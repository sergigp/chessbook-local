import { z } from 'zod';
import { Line } from '../chess/line';
import { San } from '../chess/san';
import { Side } from '../chess/side';
import { Uci } from '../chess/uci';
import { RepertoireId } from '../repertoire/repertoire-id';
import { GameSourceName } from './game-source';

/** Where a game left the repertoire. mistake = I deviated; gap = opponent played a needed, unprepared move. */
export const GameReviewItem = z.object({
  gameId: z.string(),
  source: GameSourceName,
  url: z.string(),
  playedAt: z.iso.datetime(),
  mySide: Side,
  opponent: z.string(),
  opponentRating: z.number().int().optional(),
  result: z.enum(['win', 'loss', 'draw']),
  repertoireId: RepertoireId,
  kind: z.enum(['mistake', 'gap']),
  /** moves before the deviation */
  line: Line,
  sanLine: z.array(San),
  playedUci: Uci,
  playedSan: San,
  expectedUci: Uci.optional(),
  expectedSan: San.optional(),
  incidence: z.number().optional(),
  openingName: z.string().optional(),
});
export type GameReviewItem = z.infer<typeof GameReviewItem>;
