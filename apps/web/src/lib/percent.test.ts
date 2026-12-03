import { describe, expect, it } from 'vitest';
import { formatIncidence, formatPercent } from './percent';

describe('formatPercent', () => {
  it('should round, clamp and mark small non-zero values', () => {
    expect([0, 0.001, 0.034, 0.734, 1, 1.2, -1].map(formatPercent)).toEqual([
      '0%',
      '<1%',
      '3%',
      '73%',
      '100%',
      '100%',
      '0%',
    ]);
  });
});

describe('formatIncidence', () => {
  it('should keep a decimal if small', () => {
    expect([formatIncidence(0.0004), formatIncidence(0.042), formatIncidence(0.4602)]).toEqual([
      '<0.1%',
      '4.2%',
      '46%',
    ]);
  });
});
