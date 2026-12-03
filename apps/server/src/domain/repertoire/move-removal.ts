import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { TransactionScope } from '../../infrastructure/shared/transactor';

/** Deletes the moves and their notes (cards and reviews go with the moves). Run it in a transaction. */
export async function removeMoves(
  scope: Pick<TransactionScope, 'moves' | 'notes'>,
  moves: readonly RepertoireMove[],
): Promise<void> {
  await scope.notes.delete(moves.map(({ repertoireId, epd, uci }) => ({ repertoireId, epd, uci })));
  await scope.moves.delete(moves.map((move) => move.id));
}
