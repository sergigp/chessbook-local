import { describe, expect, it } from 'vitest';
import { clampRating, preferredTimeControl, RATING_MAX, RATING_MIN } from './rating';

describe('preferredTimeControl', () => {
  it('should prefer rapid, then blitz, classical and bullet', () => {
    expect([
      preferredTimeControl({ bullet: 1200, blitz: 1500, rapid: 1600 }),
      preferredTimeControl({ bullet: 1200, classical: 1700 }),
      preferredTimeControl({ bullet: 1200 }),
      preferredTimeControl({}),
    ]).toEqual(['rapid', 'classical', 'bullet', undefined]);
  });
});

describe('clampRating', () => {
  it('should round and keep the rating in range', () => {
    expect([clampRating(1512.6), clampRating(100), clampRating(4000)]).toEqual([1513, RATING_MIN, RATING_MAX]);
  });
});
