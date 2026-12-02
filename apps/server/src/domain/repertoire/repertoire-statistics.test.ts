import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { MoveCharacteristics } from './move-characteristics';
import { repertoireStatistics, type WeightedMove } from './repertoire-statistics';

describe('repertoireStatistics', () => {
  it('should average each characteristic weighted by incidence', () => {
    const moves = [
      weighted(0.75, { peerScore: 0.6, evalLoss: 0, moveProbability: 0.5, masterShare: 0.3 }),
      weighted(0.25, { peerScore: 0.2, evalLoss: 150, moveProbability: 0.1, masterShare: 0.1 }),
    ];

    // effectiveness 0.75×0.6 + 0.25×0.2 = 0.5; soundness 0.75×1 + 0.25×0.5 = 0.875;
    // learnability 0.75×0.4 + 0.25×0.1 = 0.325
    expect(repertoireStatistics(moves)).toEqual({ effectiveness: 50, soundness: 88, learnability: 33, total: 171 });
  });

  it('should only average the moves with data and floor soundness at 0', () => {
    const moves = [
      weighted(0.5, { peerScore: undefined, evalLoss: 450 }),
      weighted(0.5, { peerScore: 0.7, evalLoss: undefined }),
    ];

    expect(repertoireStatistics(moves)).toMatchObject({ effectiveness: 70, soundness: 0 });
  });

  it('should average plainly when no move has any incidence', () => {
    const moves = [weighted(0, { peerScore: 0.2 }), weighted(0, { peerScore: 0.6 })];

    expect(repertoireStatistics(moves)?.effectiveness).toEqual(40);
  });

  it('should score 0 for a characteristic no move has data for', () => {
    const moves = [weighted(1, { peerScore: undefined, evalLoss: undefined, moveProbability: 0, masterShare: 0 })];

    expect(repertoireStatistics(moves)).toEqual({ effectiveness: 0, soundness: 0, learnability: 0, total: 0 });
  });

  it('should have no statistics without own moves', () => {
    expect(repertoireStatistics([])).toBeUndefined();
  });
});

function weighted(incidence: number, overrides: Partial<MoveCharacteristics>): WeightedMove {
  return {
    incidence,
    characteristics: {
      uci: 'e2e4' as Uci,
      san: 'e4' as San,
      epdAfter: 'after' as Epd,
      games: 100,
      moveProbability: 0.5,
      peerScore: 0.5,
      masterShare: 0,
      evalLoss: undefined,
      ...overrides,
    },
  };
}
