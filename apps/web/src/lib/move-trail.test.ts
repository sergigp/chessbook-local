import { describe, expect, it } from 'vitest';
import { nextTrail } from './move-trail';

describe('nextTrail', () => {
  it('should keep the trail while stepping back along it', () => {
    expect([
      nextTrail(['a', 'b', 'c'], ['a']),
      nextTrail(['a', 'b'], ['a', 'x']),
      nextTrail(['a'], ['a', 'b']),
    ]).toEqual([
      ['a', 'b', 'c'],
      ['a', 'x'],
      ['a', 'b'],
    ]);
  });
});
