import { describe, expect, it } from 'vitest';
import { Line, LineParam, lineToParam } from './line';
import type { Uci } from './uci';

describe('Line', () => {
  it('should accept up to 200 moves', () => {
    expect(Line.safeParse(Array(200).fill('e2e4')).success).toEqual(true);
  });

  it('should reject more than 200 moves', () => {
    expect(Line.safeParse(Array(201).fill('e2e4')).success).toEqual(false);
  });
});

describe('LineParam', () => {
  it('should parse an empty string as the start position', () => {
    expect(LineParam.safeParse('')).toEqual({ success: true, data: [] });
  });

  it('should parse comma separated moves', () => {
    expect(LineParam.safeParse('e2e4,e7e5')).toEqual({ success: true, data: ['e2e4', 'e7e5'] });
  });

  it.each(['e2e4,', 'e2e4,O-O', 'e2e4 e7e5'])('should reject %s', (value) => {
    expect(LineParam.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual(['Invalid line']);
  });

  it('should format a line as a param', () => {
    expect(lineToParam(['e2e4', 'e7e5'] as Uci[])).toEqual('e2e4,e7e5');
  });
});
