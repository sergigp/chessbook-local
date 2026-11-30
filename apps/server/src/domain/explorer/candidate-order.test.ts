import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import { sortCandidates } from './candidate-order';

describe('candidate order', () => {
  it('should sort by band popularity then masters share', () => {
    const candidates = [
      candidate('a', 0.1, 0),
      candidate('b', 0, 0.3),
      candidate('c', 0.5, 0.1),
      candidate('d', 0, 0.6),
    ];

    expect(sortCandidates(candidates).map((move) => move.san)).toEqual(['c', 'a', 'd', 'b']);
  });

  it('should keep every candidate in non increasing popularity', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }))),
        (stats) => {
          const sorted = sortCandidates(
            stats.map(([probability, share], index) => candidate(`m${index}`, probability, share)),
          );
          expect(sorted).toHaveLength(stats.length);
          expect(
            sorted.every(
              (move, index) => index === 0 || (sorted[index - 1]?.moveProbability ?? 0) >= move.moveProbability,
            ),
          ).toBe(true);
        },
      ),
    );
  });
});

function candidate(san: string, moveProbability: number, masterShare: number): CandidateMove {
  return {
    uci: 'e2e4' as Uci,
    san: san as San,
    epdAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -' as Epd,
    games: 0,
    moveProbability,
    masterGames: 0,
    masterShare,
    peer: { white: 0, draws: 0, black: 0 },
    evaluationPending: false,
    badges: [],
    inRepertoire: false,
  };
}
