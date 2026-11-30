import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import { withBadges } from './candidate-badges';

describe('candidate badges', () => {
  it('should mark moves losing 70 centipawns as dubious and 150 as mistakes', () => {
    const candidates = [
      candidate({ uci: 'g1f3', evaluation: cloud(40) }),
      candidate({ uci: 'f2f4', evaluation: cloud(-30) }),
      candidate({ uci: 'd1h5', evaluation: cloud(-110) }),
      candidate({ uci: 'b1c3', evaluation: cloud(-29) }),
    ];

    expect(withBadges(candidates, 'white').map((move) => [move.uci, move.badges])).toEqual([
      ['g1f3', []],
      ['f2f4', ['dubious']],
      ['d1h5', ['mistake']],
      ['b1c3', []],
    ]);
  });

  it('should judge evaluations from the mover point of view', () => {
    const candidates = [
      candidate({ uci: 'e7e5', evaluation: cloud(30) }),
      candidate({ uci: 'g7g5', evaluation: cloud(120) }),
    ];

    expect(withBadges(candidates, 'black').map((move) => move.badges)).toEqual([[], ['dubious']]);
  });

  it('should treat a missed mate as a mistake', () => {
    const candidates = [
      candidate({ uci: 'd1h5', evaluation: { mate: 2, depth: 30, source: 'cloud' } }),
      candidate({ uci: 'g1f3', evaluation: cloud(900) }),
    ];

    expect(withBadges(candidates, 'white').map((move) => move.badges)).toEqual([[], ['mistake']]);
  });

  it('should mark a rare move scoring better than the most popular one as a hidden gem', () => {
    const candidates = [
      candidate({ uci: 'g1f3', moveProbability: 0.6, games: 60_000, peerScore: 0.52 }),
      candidate({ uci: 'd2d4', moveProbability: 0.02, games: 2_000, peerScore: 0.55 }),
      candidate({ uci: 'f2f4', moveProbability: 0.02, games: 150, peerScore: 0.7 }),
      candidate({ uci: 'b1c3', moveProbability: 0.05, games: 5_000, peerScore: 0.6 }),
      candidate({ uci: 'd1h5', moveProbability: 0.02, games: 2_000, peerScore: 0.54 }),
    ];

    expect(withBadges(candidates, 'white').map((move) => [move.uci, move.badges])).toEqual([
      ['g1f3', []],
      ['d2d4', ['hidden-gem']],
      ['f2f4', []],
      ['b1c3', []],
      ['d1h5', []],
    ]);
  });

  it('should not call a dubious move a hidden gem', () => {
    const candidates = [
      candidate({ uci: 'g1f3', moveProbability: 0.6, games: 60_000, peerScore: 0.52, evaluation: cloud(40) }),
      candidate({ uci: 'f2f4', moveProbability: 0.02, games: 2_000, peerScore: 0.62, evaluation: cloud(-40) }),
    ];

    expect(withBadges(candidates, 'white').map((move) => move.badges)).toEqual([[], ['dubious']]);
  });

  it('should never badge the best evaluated move and never give two badges', () => {
    fc.assert(
      fc.property(
        fc.array(arbitraryCandidate(), { minLength: 1, maxLength: 12 }),
        fc.constantFrom('white', 'black'),
        (candidates, mover) => {
          const badged = withBadges(candidates, mover);
          const sign = mover === 'white' ? 1 : -1;
          const evaluated = badged.filter((move) => move.evaluation?.cp !== undefined);
          const best = Math.max(...evaluated.map((move) => sign * (move.evaluation?.cp ?? 0)));
          expect(badged.every((move) => move.badges.length <= 1)).toBe(true);
          expect(
            evaluated
              .filter((move) => sign * (move.evaluation?.cp ?? 0) === best)
              .every((move) => !move.badges.includes('dubious') && !move.badges.includes('mistake')),
          ).toBe(true);
          expect(badged.map(({ badges: _, ...move }) => move)).toEqual(
            candidates.map(({ badges: _, ...move }) => move),
          );
        },
      ),
    );
  });
});

function cloud(cp: number): Evaluation {
  return { cp, depth: 30, source: 'cloud' };
}

function candidate({ uci, ...overrides }: Omit<Partial<CandidateMove>, 'uci'> & { uci?: string }): CandidateMove {
  return {
    uci: 'e2e4' as Uci,
    san: 'e4' as San,
    epdAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -' as Epd,
    games: 1000,
    moveProbability: 0.1,
    masterGames: 0,
    masterShare: 0,
    peer: { white: 0, draws: 0, black: 0 },
    peerScore: 0.5,
    evaluationPending: false,
    badges: [],
    inRepertoire: false,
    ...overrides,
    ...(uci === undefined ? {} : { uci: uci as Uci }),
  };
}

function arbitraryCandidate(): fc.Arbitrary<CandidateMove> {
  return fc
    .record({
      moveProbability: fc.double({ min: 0, max: 1, noNaN: true }),
      games: fc.nat({ max: 100_000 }),
      peerScore: fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: undefined }),
      cp: fc.option(fc.integer({ min: -1000, max: 1000 }), { nil: undefined }),
    })
    .map(({ cp, ...stats }) => candidate({ ...stats, evaluation: cp === undefined ? undefined : cloud(cp) }));
}
