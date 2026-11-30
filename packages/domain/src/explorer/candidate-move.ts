import { z } from 'zod';
import { Epd } from '../chess/epd';
import { San } from '../chess/san';
import { Uci } from '../chess/uci';
import { Badge } from './badge';
import { Evaluation } from './evaluation';
import { Results } from './results';

export const CandidateMove = z.object({
  uci: Uci,
  san: San,
  epdAfter: Epd,
  openingName: z.string().optional(),
  eco: z.string().optional(),
  /** games in the user's rating band */
  games: z.number().int(),
  /** share of band games at this position that played this move, 0..1 */
  moveProbability: z.number(),
  masterGames: z.number().int(),
  /** share of master games at this position, 0..1 */
  masterShare: z.number(),
  /** band results after the move (White POV) */
  peer: Results,
  /** score for the side that plays the move, 0..1, undefined without games */
  peerScore: z.number().optional(),
  evaluation: Evaluation.optional(),
  evaluationPending: z.boolean(),
  badges: z.array(Badge),
  inRepertoire: z.boolean(),
});
export type CandidateMove = z.infer<typeof CandidateMove>;
