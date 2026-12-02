import type { Note } from '@chessbook/domain/repertoire/note';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { ReviewLog } from '../practice/review-log';
import type { SrsCard } from '../practice/srs-card';

/** Everything deleted with a single removed move, kept so Undo can put it back exactly. */
export interface RemovedMove {
  readonly move: RepertoireMove;
  readonly card?: SrsCard | undefined;
  /** in the order they were logged */
  readonly reviews: readonly ReviewLog[];
  readonly note?: Note | undefined;
}
