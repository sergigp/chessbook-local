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
  const sans = Array.from(parsePgn(pgn)[0]?.moves.mainline() ?? [], (node) => node.san);
  const moves = playedMoves(sans);
  return { moves, startPly: reachedPly(moves, line) };
}

/** The SANs played one after the other from the start position, up to the first that cannot be played. */
function playedMoves(sans: readonly string[]): PlayedMove[] {
  return sans.reduce<{ readonly moves: PlayedMove[]; readonly stopped: boolean }>(
    (played, san) => {
      if (played.stopped) return played;
      const move = playSan(played.moves.at(-1)?.epdAfter ?? START_EPD, san);
      return move ? { moves: [...played.moves, move], stopped: false } : { ...played, stopped: true };
    },
    { moves: [], stopped: false },
  ).moves;
}

function reachedPly(moves: readonly PlayedMove[], line: readonly Uci[]): number {
  const target = epdAfterLine([...line]);
  if (line.length === 0 || !target) return 0;
  const index = moves.findIndex((move) => move.epdAfter === target);
  return index === -1 ? Math.min(line.length, moves.length) : index + 1;
}
