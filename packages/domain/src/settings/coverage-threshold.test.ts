import { describe, expect, it } from 'vitest';
import { COVERAGE_PRESETS, CoverageThreshold } from './coverage-threshold';

describe('CoverageThreshold', () => {
  it.each([0.0001, 1 / 150, 0.1])('should accept %d', (value) => {
    expect(CoverageThreshold.safeParse(value)).toEqual({ success: true, data: value });
  });

  it('should accept every preset', () => {
    const thresholds = COVERAGE_PRESETS.map((preset) => 1 / preset.oneIn);

    expect(thresholds.map((value) => CoverageThreshold.safeParse(value).success)).toEqual(thresholds.map(() => true));
  });

  it.each([
    [0, 'Too small: expected number to be >0'],
    [-0.01, 'Too small: expected number to be >0'],
    [0.11, 'Too big: expected number to be <=0.1'],
    ['0.01', 'Invalid input: expected number, received string'],
  ])('should reject %j', (value, message) => {
    expect(CoverageThreshold.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual([message]);
  });
});
