import { z } from 'zod';
import { Epd } from '../chess/epd';
import { Line } from '../chess/line';
import { San } from '../chess/san';
import { Side } from '../chess/side';
import { CandidateMove } from './candidate-move';
import { Evaluation } from './evaluation';
import { LineEnd } from './line-end';
import { Results } from './results';
import { SavedMove } from './saved-move';

export const PositionReport = z.object({
  epd: Epd,
  line: Line,
  sanLine: z.array(San),
  sideToMove: Side,
  /** it is the repertoire side's turn */
  myTurn: z.boolean(),
  openingName: z.string().optional(),
  eco: z.string().optional(),
  /** probability of reaching this position along the line, when computable */
  incidence: z.number().optional(),
  results: Results,
  masterResults: Results,
  evaluation: Evaluation.optional(),
  /** the position's evaluation is still being computed in the background; refetch shortly */
  evaluationPending: z.boolean(),
  /** moves saved in the repertoire at this position */
  savedMoves: z.array(SavedMove),
  /** sorted by moveProbability desc */
  candidates: z.array(CandidateMove),
  /** explorer data not fetched yet (rate limited / offline); refetch shortly */
  pending: z.boolean(),
  /** the first position of the line winning for the repertoire side, when there is one */
  lineEnd: LineEnd.optional(),
});
export type PositionReport = z.infer<typeof PositionReport>;
