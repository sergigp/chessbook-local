import { describe, expect, it } from 'vitest';
import { targetPly } from './navigation-key';

describe('targetPly', () => {
  it('should step one ply with the arrow keys', () => {
    expect([targetPly('ArrowLeft', 2, 4), targetPly('ArrowRight', 2, 4)]).toEqual([1, 3]);
  });

  it('should stay within the line with the arrow keys', () => {
    expect([targetPly('ArrowLeft', 0, 4), targetPly('ArrowRight', 4, 4)]).toEqual([0, 4]);
  });

  it('should jump to the ends of the line with Home and End', () => {
    expect([targetPly('Home', 2, 4), targetPly('End', 2, 4)]).toEqual([0, 4]);
  });

  it('should ignore other keys', () => {
    expect([targetPly('a', 2, 4), targetPly(' ', 2, 4)]).toEqual([undefined, undefined]);
  });
});
