import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { playLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { groupPerformance, type PerformanceEntry } from './performance-group';

const LINES = [
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'],
  ['e2e4', 'e7e5', 'g1f3', 'g8f6'],
  ['e2e4', 'c7c5', 'g1f3'],
  ['d2d4', 'd7d5', 'c2c4'],
];

const entryArbitrary = fc
  .record({
    line: fc.constantFrom(...LINES),
    depth: fc.integer({ min: 0, max: 5 }),
    outcome: fc.constantFrom('win' as const, 'draw' as const, 'loss' as const),
  })
  .map(({ line, depth, outcome }): PerformanceEntry => ({
    side: 'white',
    start: START_EPD,
    followed: (playLine(line as Uci[]) ?? []).slice(0, depth),
    outcome,
  }));

describe('groupPerformance', () => {
  it('should assign every game to at most one group of at least the minimum size', () => {
    fc.assert(
      fc.property(fc.array(entryArbitrary, { maxLength: 40 }), fc.integer({ min: 1, max: 5 }), (entries, minGames) => {
        const groups = groupPerformance(entries, minGames);
        const grouped = groups.reduce((sum, group) => sum + group.games, 0);
        expect(groups.every((group) => group.games >= minGames)).toBe(true);
        expect(groups.every((group) => group.wins + group.draws + group.losses === group.games)).toBe(true);
        expect(grouped).toBeLessThanOrEqual(entries.length);
      }),
    );
  });

  it('should leave fewer than the minimum games ungrouped', () => {
    fc.assert(
      fc.property(fc.array(entryArbitrary, { maxLength: 40 }), (entries) => {
        const grouped = groupPerformance(entries, 3).reduce((sum, group) => sum + group.games, 0);
        expect(entries.length - grouped).toBeLessThan(3);
      }),
    );
  });
});
