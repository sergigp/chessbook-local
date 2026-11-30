import { Result } from 'better-result';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine, type PlayedMove } from '@chessbook/domain/chess/position';
import { IllegalLine } from '@chessbook/domain/repertoire/errors';

export interface WalkedLine {
  readonly moves: readonly PlayedMove[];
  /** position reached (start position for an empty line) */
  readonly epd: Epd;
  /** every position along the line, start included */
  readonly epds: readonly Epd[];
}

/** Plays a line from the start position; IllegalLine when a move is illegal. */
export function walkLine(line: Line): Result<WalkedLine, IllegalLine> {
  const moves = playLine(line);
  if (!moves) return Result.err(new IllegalLine({ line: line.join(','), message: 'Illegal line' }));
  const epds = [START_EPD, ...moves.map((move) => move.epdAfter)];
  return Result.ok({ moves, epd: epds.at(-1) ?? START_EPD, epds });
}
