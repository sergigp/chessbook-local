import type { Epd } from '@chessbook/domain/chess/epd';
import type { PlayedMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';

/** Enabled own moves of a repertoire by position. */
export type RepertoireBook = ReadonlyMap<Epd, readonly RepertoireMove[]>;

/** First ply at which a game left a repertoire, before deciding whether an opponent novelty is a gap. */
export type Deviation =
  /** I played something else than my saved move(s) */
  | { readonly kind: 'mistake'; readonly ply: number; readonly expectedUci: Uci }
  /** the opponent's move reached a position where I have no saved move */
  | { readonly kind: 'novelty'; readonly ply: number }
  /** my turn without saved move (repertoire never covered this position) */
  | { readonly kind: 'left'; readonly ply: number }
  /** the whole game stayed inside the repertoire */
  | { readonly kind: 'end' };

export function bookOf(moves: readonly RepertoireMove[]): RepertoireBook {
  const book = new Map<Epd, RepertoireMove[]>();
  for (const move of moves.filter((candidate) => candidate.mine && !candidate.disabled)) {
    book.set(move.epd, [...(book.get(move.epd) ?? []), move]);
  }
  return book;
}

export function findDeviation(plies: readonly PlayedMove[], mySide: Side, book: RepertoireBook): Deviation {
  for (const [ply, move] of plies.entries()) {
    const deviation = deviationAt(move, ply, mySide, book);
    if (deviation) return deviation;
  }
  return { kind: 'end' };
}

/** Number of plies the game followed inside the repertoire. */
export function followedPlies(deviation: Deviation, plies: readonly PlayedMove[]): number {
  return deviation.kind === 'end' ? plies.length : deviation.ply;
}

function deviationAt(move: PlayedMove, ply: number, mySide: Side, book: RepertoireBook): Deviation | undefined {
  if (move.side !== mySide) return book.has(move.epdAfter) ? undefined : { kind: 'novelty', ply };
  const own = book.get(move.epdBefore) ?? [];
  const expected = own[0];
  if (!expected) return { kind: 'left', ply };
  return own.some((saved) => saved.uci === move.uci) ? undefined : { kind: 'mistake', ply, expectedUci: expected.uci };
}
