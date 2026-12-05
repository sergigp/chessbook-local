import { describe, expect, it } from 'vitest';
import { WinningThreshold } from './winning-threshold';

describe('WinningThreshold', () => {
  it('should accept only the winning threshold choices', () => {
    const inputs = [1, 1.5, 2, 2.5, 3, 0.5, 1.2, 3.5, '1.5'];

    expect(inputs.map((input) => WinningThreshold.safeParse(input).success)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });
});
