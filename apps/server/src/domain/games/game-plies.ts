import { START_EPD } from '@chessbook/domain/chess/epd';
import { playSan, type PlayedMove } from '@chessbook/domain/chess/position';
import { parsePgn } from 'chessops/pgn';

/** Main line of the first game of a PGN from the standard start, stopping at the first illegal move. */
export function pliesOf(pgn: string): PlayedMove[] {
  const game = parsePgn(pgn)[0];
  if (!game) return [];
  const plies: PlayedMove[] = [];
  for (const node of game.moves.mainline()) {
    const move = playSan(plies.at(-1)?.epdAfter ?? START_EPD, node.san);
    if (!move) break;
    plies.push(move);
  }
  return plies;
}
