import { describe, expect, it } from 'vitest';
import { lineKey, parseLineParam, startsWithLine } from './line-param';

describe('parseLineParam', () => {
  it('should parse a legal line', () => {
    expect(parseLineParam('e2e4,e7e5,g1f3')).toEqual(['e2e4', 'e7e5', 'g1f3']);
  });

  it('should fall back to the start for missing, malformed or illegal lines', () => {
    expect([
      parseLineParam(undefined),
      parseLineParam(''),
      parseLineParam('e2e4,zz'),
      parseLineParam('e2e4,e2e4'),
    ]).toEqual([[], [], [], []]);
  });

  it('should round-trip through its key', () => {
    expect(parseLineParam(lineKey(['d2d4', 'g8f6']))).toEqual(['d2d4', 'g8f6']);
  });

  it('should tell whether a line extends another', () => {
    expect([
      startsWithLine(['a', 'b'], ['a']),
      startsWithLine(['a'], ['a', 'b']),
      startsWithLine(['a'], ['b']),
    ]).toEqual([true, false, false]);
  });
});
