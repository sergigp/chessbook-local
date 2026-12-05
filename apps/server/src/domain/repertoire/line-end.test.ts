import { describe, expect, it } from 'vitest';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import { firstWinningIndex, isWinningFor } from './line-end';

describe('isWinningFor', () => {
  it('should count an advantage at the threshold as winning for either side', () => {
    expect([
      isWinningFor(cp(150), 'white', 1.5),
      isWinningFor(cp(-150), 'black', 1.5),
      isWinningFor(cp(149), 'white', 1.5),
      isWinningFor(cp(-149), 'black', 1.5),
      isWinningFor(cp(150), 'black', 1.5),
      isWinningFor(cp(-150), 'white', 1.5),
    ]).toEqual([true, true, false, false, false, false]);
  });

  it('should count a mate for the side as winning and a mate against it as not', () => {
    expect([
      isWinningFor(mate(3), 'white', 3),
      isWinningFor(mate(-3), 'black', 3),
      isWinningFor(mate(-3), 'white', 1),
      isWinningFor(mate(3), 'black', 1),
    ]).toEqual([true, true, false, false]);
  });
});

describe('firstWinningIndex', () => {
  it('should find the first winning position along a line', () => {
    expect([
      firstWinningIndex([undefined, cp(20), cp(200), cp(300)], 'white', 1.5),
      firstWinningIndex([undefined, cp(20), cp(120)], 'white', 1.5),
      firstWinningIndex([], 'white', 1.5),
    ]).toEqual([2, undefined, undefined]);
  });
});

function cp(value: number): Evaluation {
  return { cp: value, depth: 30, source: 'cloud' };
}

function mate(value: number): Evaluation {
  return { mate: value, depth: 30, source: 'cloud' };
}
