import { describe, expect, it } from 'vitest';
import { DEFAULT_WEIGHTS, pointsLeft } from './autofill-points';

describe('pointsLeft', () => {
  it('should count the points not yet assigned', () => {
    expect([pointsLeft(DEFAULT_WEIGHTS), pointsLeft({ effectiveness: 1, soundness: 0, learnability: 2 })]).toEqual([
      0, 3,
    ]);
  });
});
