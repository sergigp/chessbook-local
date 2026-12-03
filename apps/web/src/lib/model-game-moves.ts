import { parsePgn } from 'chessops/pgn';
import { START_EPD } from '@chessbook/domain/chess/epd';
import type { Uci } from '@chessbook/domain/chess/uci';
import { epdAfterLine, playSan, type PlayedMove } from '@chessbook/domain/chess/position';

export interface ModelGameMoves {
  readonly moves: readonly PlayedMove[];
  /** ply at which the game reaches the position of the given line (transpositions included) */
  readonly startPly: number;
}

/**
 * Main line of a PGN, played from the initial position, plus where it reaches `line`'s position.
 * Stops at the first move it cannot play.
 */
export function modelGameMoves(pgn: string, line: readonly Uci[]): ModelGameMoves {
  const game = parsePgn(pgn)[0];
  const moves: PlayedMove[] = [];
  let epd = START_EPD;
  for (const node of game?.moves.mainline() ?? []) {
    const played = playSan(epd, node.san);
    if (!played) break;
    moves.push(played);
    epd = played.epdAfter;
  }
  return { moves, startPly: reachedPly(moves, line) };
}

function reachedPly(moves: readonly PlayedMove[], line: readonly Uci[]): number {
  const target = epdAfterLine([...line]);
  if (line.length === 0 || !target) return 0;
  const index = moves.findIndex((move) => move.epdAfter === target);
  return index === -1 ? Math.min(line.length, moves.length) : index + 1;
}
