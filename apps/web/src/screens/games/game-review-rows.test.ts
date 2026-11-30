import { describe, expect, it } from 'vitest';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import type { OpeningPerformance } from '@chessbook/domain/games/opening-performance';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { formatIncidence, formatSanLine, toGapRows, toMistakeRows, toPerformanceRows } from './game-review-rows';

const now = new Date('2026-11-30T12:00:00.000Z');

const reviewItem = (overrides: Partial<GameReviewItem> = {}): GameReviewItem => ({
  gameId: 'g1',
  source: 'lichess',
  url: 'https://lichess.org/g1',
  playedAt: '2026-11-28T18:00:00.000Z',
  mySide: 'white',
  opponent: 'magnus',
  opponentRating: 1620,
  result: 'loss',
  repertoireId: 'rep-white' as RepertoireId,
  kind: 'mistake',
  line: ['e2e4', 'e7e5'] as Uci[],
  sanLine: ['e4', 'e5'] as San[],
  playedUci: 'f1c4' as Uci,
  playedSan: 'Bc4' as San,
  expectedUci: 'g1f3' as Uci,
  expectedSan: 'Nf3' as San,
  ...overrides,
});

describe('formatSanLine', () => {
  it('should number moves from the start or from a black move', () => {
    expect([formatSanLine(['e4', 'e5', 'Nf3']), formatSanLine(['e5', 'Nf3'], 1), formatSanLine([])]).toEqual([
      '1. e4 e5 2. Nf3',
      '1… e5 2. Nf3',
      '',
    ]);
  });
});

describe('toMistakeRows', () => {
  it('should describe what I played against what my repertoire says, newest first', () => {
    const older = reviewItem({
      gameId: 'old',
      playedAt: '2025-03-01T10:00:00.000Z',
      opponentRating: undefined,
      expectedSan: undefined,
    });
    const newer = reviewItem();
    const gap = reviewItem({ gameId: 'gap', kind: 'gap' });
    expect(toMistakeRows([older, gap, newer], now)).toEqual([
      {
        id: 'g1',
        item: newer,
        title: 'vs magnus (1620)',
        description: 'You played Bc4, your repertoire says Nf3',
        result: 'loss',
        date: 'Nov 28',
      },
      {
        id: 'old',
        item: older,
        title: 'vs magnus',
        description: 'You played Bc4',
        result: 'loss',
        date: 'Mar 1, 2025',
      },
    ]);
  });
});

describe('toGapRows', () => {
  it('should merge games that reached the same unanswered opponent move', () => {
    const gap = (gameId: string, playedAt: string, playedUci: string, playedSan: string) =>
      reviewItem({
        gameId,
        playedAt,
        kind: 'gap',
        mySide: 'black',
        repertoireId: 'rep-black' as RepertoireId,
        line: ['e2e4', 'c7c5'] as Uci[],
        sanLine: ['e4', 'c5'] as San[],
        playedUci: playedUci as Uci,
        playedSan: playedSan as San,
        expectedUci: undefined,
        expectedSan: undefined,
        incidence: 0.05,
        openingName: 'Sicilian Defense',
      });
    const first = gap('a', '2026-11-01T00:00:00.000Z', 'c2c3', 'c3');
    const second = gap('b', '2026-11-20T00:00:00.000Z', 'c2c3', 'c3');
    const other = gap('c', '2026-11-21T00:00:00.000Z', 'b1c3', 'Nc3');
    expect(toGapRows([first, other, second])).toEqual([
      {
        id: 'rep-black|e2e4,c7c5,c2c3',
        repertoireId: 'rep-black',
        mySide: 'black',
        line: ['e2e4', 'c7c5', 'c2c3'],
        lineSan: '1. e4 c5 2. c3',
        openingName: 'Sicilian Defense',
        games: 2,
        incidence: 0.05,
        item: second,
      },
      {
        id: 'rep-black|e2e4,c7c5,b1c3',
        repertoireId: 'rep-black',
        mySide: 'black',
        line: ['e2e4', 'c7c5', 'b1c3'],
        lineSan: '1. e4 c5 2. Nc3',
        openingName: 'Sicilian Defense',
        games: 1,
        incidence: 0.05,
        item: other,
      },
    ]);
  });
});

describe('toPerformanceRows', () => {
  it('should name the lines and sort them by games', () => {
    const entry = (overrides: Partial<OpeningPerformance>): OpeningPerformance => ({
      side: 'white',
      line: ['e2e4'] as Uci[],
      sanLine: ['e4'] as San[],
      name: "King's Pawn Game",
      games: 5,
      wins: 3,
      draws: 1,
      losses: 1,
      score: 0.7,
      ...overrides,
    });
    expect(
      toPerformanceRows([
        entry({}),
        entry({
          side: 'black',
          line: [],
          sanLine: [],
          name: undefined,
          games: 9,
          wins: 6,
          draws: 0,
          losses: 3,
          score: 0.667,
        }),
      ]),
    ).toEqual([
      {
        id: 'black|',
        side: 'black',
        line: [],
        lineSan: 'Starting position',
        name: 'All games as Black',
        games: 9,
        wins: 6,
        draws: 0,
        losses: 3,
        score: 0.667,
      },
      {
        id: 'white|e2e4',
        side: 'white',
        line: ['e2e4'],
        lineSan: '1. e4',
        name: "King's Pawn Game",
        games: 5,
        wins: 3,
        draws: 1,
        losses: 1,
        score: 0.7,
      },
    ]);
  });
});

describe('formatIncidence', () => {
  it('should print a readable percentage', () => {
    expect([
      formatIncidence(0.034),
      formatIncidence(0.25),
      formatIncidence(0.0004),
      formatIncidence(undefined),
    ]).toEqual(['3.4%', '25%', '<0.1%', undefined]);
  });
});
