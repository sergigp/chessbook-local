import { START_EPD } from '@chessbook/domain/chess/epd';
import { playSan, type PlayedMove } from '@chessbook/domain/chess/position';
import { parsePgn } from 'chessops/pgn';

/** Main line of the first game of a PGN from the standard start, stopping at the first illegal move. */
export function pliesOf(pgn: string): PlayedMove[] {
  const game = parsePgn(pgn)[0];
  if (!game) return [];
  return [...game.moves.mainline()].reduce<{ plies: PlayedMove[]; legal: boolean }>(
    ({ plies, legal }, node) => {
      const move = legal ? playSan(plies.at(-1)?.epdAfter ?? START_EPD, node.san) : undefined;
      return move ? { plies: [...plies, move], legal } : { plies, legal: false };
    },
    { plies: [], legal: true },
  ).plies;
}
