import { describe, expect, it } from 'vitest';
import { Results, scoreFor, totalGames } from './results';

describe('Results', () => {
  it('should accept game counts', () => {
    expect(Results.safeParse({ white: 3, draws: 0, black: 1 })).toEqual({
      success: true,
      data: { white: 3, draws: 0, black: 1 },
    });
  });

  it.each([
    { white: -1, draws: 0, black: 0 },
    { white: 0, draws: -1, black: 0 },
    { white: 0, draws: 0, black: -1 },
    { white: 0.5, draws: 0, black: 0 },
  ])('should reject %o', (results) => {
    expect(Results.safeParse(results).success).toEqual(false);
  });
});

describe('scoreFor', () => {
  it('should count wins as 1 and draws as ½ for each side', () => {
    const results = { white: 5, draws: 2, black: 3 };

    expect([totalGames(results), scoreFor(results, 'white'), scoreFor(results, 'black')]).toEqual([10, 0.6, 0.4]);
  });

  it('should have no score without games', () => {
    expect(scoreFor({ white: 0, draws: 0, black: 0 }, 'white')).toBeUndefined();
  });
});
