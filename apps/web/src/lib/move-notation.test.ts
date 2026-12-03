import { describe, expect, it } from 'vitest';
import { formatSanLine, formatSansFrom, moveLabel } from './move-notation';

describe('moveLabel', () => {
  it('should label moves with their number', () => {
    expect([moveLabel(0, 'e4'), moveLabel(5, 'Bc5')]).toEqual(['1.e4', '3…Bc5']);
  });
});

describe('formatSanLine', () => {
  it('should number a line from the start position', () => {
    expect([formatSanLine(['e4', 'e5', 'Nf3']), formatSanLine([])]).toEqual(['1.e4 e5 2.Nf3', 'Starting position']);
  });
});

describe('formatSansFrom', () => {
  it('should number a SAN line from any ply', () => {
    expect([formatSansFrom(4, ['Bf4', 'e6', 'e3']), formatSansFrom(5, ['e6', 'e3', 'Nf6'])]).toEqual([
      '3.Bf4 e6 4.e3',
      '3…e6 4.e3 Nf6',
    ]);
  });
});
