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
  it('should group games at the deepest shared position, largest groups first then the deepest', () => {
    const entries = [
      entry('e2e4,e7e5,g1f3,b8c6,f1b5', 'win'),
      entry('d2d4,d7d5,c2c4', 'win'),
      entry('e2e4,e7e5,g1f3,g8f6', 'loss'),
      entry('e2e4,e7e5,g1f3,b8c6,f1b5', 'draw'),
      entry('e2e4,c7c5', 'loss'),
      entry('d2d4,d7d5,c2c4', 'win'),
      entry('e2e4,e7e5,g1f3,g8f6', 'win'),
    ];

    expect(groupPerformance(entries, 2)).toEqual([
      group('e2e4,e7e5,g1f3,b8c6,f1b5', { wins: 1, draws: 1, losses: 0 }),
      group('e2e4,e7e5,g1f3,g8f6', { wins: 1, draws: 0, losses: 1 }),
      group('d2d4,d7d5,c2c4', { wins: 2, draws: 0, losses: 0 }),
    ]);
  });

  it('should count a game once at a position it reaches twice', () => {
    const shuffle = 'g1f3,g8f6,f3g1,f6g8';

    // the start position comes back after 4 plies; the deepest other position (after 2.Ng1) takes both games
    expect(groupPerformance([entry(shuffle, 'win'), entry(shuffle, 'loss')], 2)).toEqual([
      group('g1f3,g8f6,f3g1', { wins: 1, draws: 0, losses: 1 }),
    ]);
  });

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

function entry(line: string, outcome: PerformanceEntry['outcome']): PerformanceEntry {
  return { side: 'white', start: START_EPD, followed: playLine(line.split(',') as Uci[]) ?? [], outcome };
}

function group(line: string, outcomes: { wins: number; draws: number; losses: number }) {
  const followed = playLine(line.split(',') as Uci[]) ?? [];
  return { side: 'white', epd: followed.at(-1)?.epdAfter, line: followed, games: 2, ...outcomes };
}
