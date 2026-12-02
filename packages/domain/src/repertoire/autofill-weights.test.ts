import { describe, expect, it } from 'vitest';
import { AutofillWeights } from './autofill-weights';

describe('AutofillWeights', () => {
  it('should accept 6 points spread over the characteristics', () => {
    const weights = { effectiveness: 0, soundness: 6, learnability: 0 };

    expect(AutofillWeights.safeParse(weights)).toEqual({ success: true, data: weights });
  });

  it('should reject weights not adding up to 6', () => {
    const result = AutofillWeights.safeParse({ effectiveness: 2, soundness: 2, learnability: 1 });

    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['Assign exactly 6 points']);
  });

  it.each([
    { effectiveness: -1, soundness: 6, learnability: 1 },
    { effectiveness: 7, soundness: 0, learnability: -1 },
    { effectiveness: 1.5, soundness: 1.5, learnability: 3 },
  ])('should reject out of range points %o', (weights) => {
    expect(AutofillWeights.safeParse(weights).success).toEqual(false);
  });
});
