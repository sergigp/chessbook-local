import type { PlayedMove } from '@chessbook/domain/chess/position';
import type { MoveSource } from '@chessbook/domain/repertoire/move-source';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';

/** A freshly saved edge; `mine` when played by the repertoire side. */
export function newRepertoireMove(
  id: string,
  repertoire: Repertoire,
  played: PlayedMove,
  source: MoveSource,
  createdAt: Date,
): RepertoireMove {
  return {
    id,
    repertoireId: repertoire.id,
    epd: played.epdBefore,
    uci: played.uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: played.side === repertoire.side,
    source,
    disabled: false,
    createdAt: createdAt.toISOString(),
  };
}
