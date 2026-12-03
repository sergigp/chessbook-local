import { z } from 'zod';
import { Note } from '@chessbook/domain/repertoire/note';
import { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { ReviewLog } from '../practice/review-log';
import { SrsCard } from '../practice/srs-card';

/** Everything deleted with a single removed move, kept so Undo can put it back exactly. */
export const RemovedMove = z.object({
  move: RepertoireMove,
  card: SrsCard.optional(),
  /** in the order they were logged */
  reviews: z.array(ReviewLog),
  note: Note.optional(),
});
export type RemovedMove = z.infer<typeof RemovedMove>;
