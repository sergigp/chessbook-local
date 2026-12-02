import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import { chooseAutofillMove } from './autofill-choice';
import type { MoveCharacteristics } from './move-characteristics';

const BALANCED: AutofillWeights = { effectiveness: 2, soundness: 2, learnability: 2 };

describe('chooseAutofillMove', () => {
  it('should only consider moves with at least 50 games and an eval loss under 150', () => {
    const candidates = [
      candidate('a', { games: 49, peerScore: 1 }),
      candidate('b', { evalLoss: 150, peerScore: 1 }),
      candidate('c', { games: 50, evalLoss: 149, peerScore: 0.2 }),
    ];

    expect(chooseAutofillMove(candidates, BALANCED)?.uci).toEqual('c');
  });

  it('should choose nothing without an eligible move', () => {
    expect(chooseAutofillMove([candidate('a', { games: 10 })], BALANCED)).toBeUndefined();
  });

  it.each<[string, AutofillWeights, string]>([
    ['the best peer score for effectiveness', { effectiveness: 6, soundness: 0, learnability: 0 }, 'effective'],
    ['the lowest eval loss for soundness', { effectiveness: 0, soundness: 6, learnability: 0 }, 'sound'],
    ['the most popular move for learnability', { effectiveness: 0, soundness: 0, learnability: 6 }, 'popular'],
  ])('should choose %s', (_, weights, expected) => {
    const candidates = [
      candidate('effective', { peerScore: 0.7, evalLoss: 60, moveProbability: 0.3, masterShare: 0 }),
      candidate('sound', { peerScore: 0.4, evalLoss: 0, moveProbability: 0.3, masterShare: 0.1 }),
      // popularity is the band probability plus the masters share: 0.2 + 0.5 beats 0.5 + 0
      candidate('popular', { peerScore: 0.5, evalLoss: 30, moveProbability: 0.2, masterShare: 0.5 }),
      candidate('band', { peerScore: 0.45, evalLoss: 40, moveProbability: 0.5, masterShare: 0 }),
    ];

    expect(chooseAutofillMove(candidates, weights)?.uci).toEqual(expected);
  });

  it('should weigh every characteristic by its normalised value', () => {
    const weights = { effectiveness: 3, soundness: 0, learnability: 3 };
    const candidates = [
      // effectiveness 0.5, learnability 0.2 → 2.1
      candidate('a', { peerScore: 0.5, moveProbability: 0.2 }),
      // effectiveness 1, learnability 0 → 3
      candidate('b', { peerScore: 0.6, moveProbability: 0.1 }),
      // effectiveness 0, learnability 1 → 3, but fewer games than b
      candidate('c', { peerScore: 0.4, moveProbability: 0.6, games: 60 }),
    ];

    expect(chooseAutofillMove(candidates, weights)?.uci).toEqual('b');
  });

  it('should count unknown characteristics as neutral', () => {
    const weights = { effectiveness: 3, soundness: 3, learnability: 0 };
    const candidates = [
      // effectiveness unknown (0.5), soundness 1 → 4.5
      candidate('unknown', { peerScore: undefined, evalLoss: 0 }),
      // effectiveness 0, soundness 1 → 3
      candidate('worst', { peerScore: 0.4, evalLoss: 0 }),
      // effectiveness 1, soundness 0 → 3
      candidate('best', { peerScore: 0.6, evalLoss: 100 }),
    ];

    expect(chooseAutofillMove(candidates, weights)?.uci).toEqual('unknown');
  });

  it('should break ties by the more played move', () => {
    const candidates = [candidate('rare', { games: 60 }), candidate('common', { games: 80 })];

    expect(chooseAutofillMove(candidates, BALANCED)?.uci).toEqual('common');
  });
});

function candidate(uci: string, overrides: Partial<MoveCharacteristics> = {}): MoveCharacteristics {
  return {
    uci: uci as Uci,
    san: uci as San,
    epdAfter: `${uci} w - -` as Epd,
    games: 100,
    moveProbability: 0.25,
    peerScore: 0.5,
    masterShare: 0,
    evalLoss: undefined,
    ...overrides,
  };
}
