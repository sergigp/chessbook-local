import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine, type PlayedMove } from '@chessbook/domain/chess/position';
import { repertoireFromTally, tallyMoves } from './repertoire-from-games';

const NOTHING_STORED = () => false;
const NO_OWN_MOVE = () => false;

describe('tallyMoves', () => {
  it('should count a move once per game even when the game repeats the position', () => {
    const shuffle = game('g1f3,g8f6,f3g1,f6g8,g1f3');

    const tally = tallyMoves([shuffle, game('g1f3')]);

    expect(tally.get(START_EPD)?.get('g1f3')?.count).toEqual(2);
  });

  it('should only count the first 20 plies of a game', () => {
    const shuffles = 'g1f3,g8f6,f3g1,f6g8,'.repeat(5);
    const long = game(`${shuffles}e2e4`);

    const tally = tallyMoves([long]);

    expect([...tally.values()].flatMap((moves) => [...moves.keys()]).includes('e2e4')).toBe(false);
  });
});

describe('repertoireFromTally', () => {
  it('should keep my most played move and every frequent reply', () => {
    const tally = tallyMoves([
      ...times(3, 'e2e4,e7e5,g1f3'),
      ...times(2, 'e2e4,c7c5,b1c3'),
      ...times(3, 'd2d4,d7d5'),
      ...times(1, 'e2e4,e7e6,d2d4'),
    ]);

    const moves = repertoireFromTally(tally, 'white', 2, NOTHING_STORED, NO_OWN_MOVE);

    expect(moves.map(({ move, mine }) => `${move.san}${mine ? '' : '?'}`)).toEqual(['e4', 'e5?', 'Nf3', 'c5?', 'Nc3']);
  });

  it('should pick the first move in UCI order between equally played own moves', () => {
    const tally = tallyMoves([...times(2, 'g1f3'), ...times(2, 'b1c3')]);

    expect(repertoireFromTally(tally, 'white', 1, NOTHING_STORED, NO_OWN_MOVE).map(({ move }) => move.uci)).toEqual([
      'b1c3',
    ]);
  });

  it('should walk through stored moves without returning them', () => {
    const tally = tallyMoves(times(2, 'e2e4,e7e5,g1f3'));

    const moves = repertoireFromTally(tally, 'white', 1, (move) => move.uci === 'e2e4', NO_OWN_MOVE);

    expect(moves.map(({ move }) => move.uci)).toEqual(['e7e5', 'g1f3']);
  });

  it('should only follow stored own moves where the repertoire already has one', () => {
    const tally = tallyMoves([...times(3, 'e2e4,e7e5'), ...times(2, 'd2d4,d7d5')]);

    const moves = repertoireFromTally(
      tally,
      'white',
      1,
      (move) => move.uci === 'd2d4',
      (epd) => epd === START_EPD,
    );

    expect(moves.map(({ move }) => move.uci)).toEqual(['d7d5']);
  });

  it('should walk a position reached by a transposition once', () => {
    const tally = tallyMoves([...times(2, 'e2e4,e7e5,g1f3,b8c6,f1b5'), ...times(2, 'e2e4,b8c6,g1f3,e7e5,f1b5')]);

    const moves = repertoireFromTally(tally, 'white', 1, NOTHING_STORED, NO_OWN_MOVE);

    expect(moves.filter(({ move }) => move.uci === 'f1b5')).toHaveLength(1);
  });

  it('should play the side of black', () => {
    const tally = tallyMoves([...times(2, 'e2e4,c7c5'), ...times(1, 'e2e4,e7e5')]);

    expect(repertoireFromTally(tally, 'black', 1, NOTHING_STORED, NO_OWN_MOVE)).toEqual([
      { move: expect.objectContaining({ uci: 'e2e4' }), mine: false },
      { move: expect.objectContaining({ uci: 'c7c5' }), mine: true },
    ]);
  });
});

function game(line: string): PlayedMove[] {
  return playLine(line.split(',') as Line) ?? [];
}

function times(count: number, line: string): PlayedMove[][] {
  return Array.from({ length: count }, () => game(line));
}
