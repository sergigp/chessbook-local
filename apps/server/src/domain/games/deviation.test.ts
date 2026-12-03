import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { bookOf, findDeviation, followedPlies } from './deviation';

// White repertoire: 1.e4 (or 1.d4) e5 2.Nf3; the opponent reply 1…e5 is stored too.
const BOOK = bookOf([
  ...movesOf('e2e4,e7e5,g1f3', 'white'),
  ...movesOf('d2d4', 'white'),
  { ...(movesOf('e2e4,c7c5,b1c3', 'white')[2] as RepertoireMove), disabled: true },
]);

describe('findDeviation', () => {
  it.each([
    ['stay inside the repertoire to its end', 'e2e4,e7e5,g1f3', { kind: 'end' }, 3],
    ['accept any saved move', 'd2d4', { kind: 'end' }, 1],
    [
      'report my own move other than the saved one',
      'e2e4,e7e5,b1c3',
      { kind: 'mistake', ply: 2, expectedUci: 'g1f3' },
      2,
    ],
    ['report an opponent move into a position without saved move', 'e2e4,d7d5', { kind: 'novelty', ply: 1 }, 1],
    ['ignore disabled moves', 'e2e4,c7c5', { kind: 'novelty', ply: 1 }, 1],
  ])('should %s', (_, line, deviation, followed) => {
    const plies = game(line);

    const found = findDeviation(plies, 'white', BOOK);

    expect([found, followedPlies(found, plies)]).toEqual([deviation, followed]);
  });

  it('should report my turn in a position the repertoire never covered', () => {
    const plies = game('e2e4');

    expect(findDeviation(plies, 'white', bookOf([]))).toEqual({ kind: 'left', ply: 0 });
  });

  it('should only keep my enabled moves in the book', () => {
    expect([...BOOK.values()].flat().map((move) => move.uci)).toEqual(['e2e4', 'd2d4', 'g1f3']);
  });
});

function game(line: string): PlayedMove[] {
  return playLine(line.split(',') as Line) ?? [];
}

function movesOf(line: string, side: Side): RepertoireMove[] {
  return game(line).map((played, index) => ({
    id: RepertoireMoveId.parse(`${line}-${index}`),
    repertoireId: 'r-1' as RepertoireId,
    epd: played.epdBefore,
    uci: played.uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: played.side === side,
    source: 'manual',
    disabled: false,
    createdAt: '2026-11-30T00:00:00.000Z',
  }));
}
