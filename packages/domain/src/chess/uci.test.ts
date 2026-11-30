import { describe, expect, it } from 'vitest';
import { Uci } from './uci';

describe('Uci', () => {
  it.each(['e2e4', 'e1g1', 'a7a8q', 'h2h1n'])('should accept %s', (value) => {
    expect(Uci.safeParse(value)).toEqual({ success: true, data: value });
  });

  it.each(['e2e9', 'i2i4', 'e7e8k', 'E2E4', 'e2', 'e2e4q1', 'O-O', ''])('should reject %s', (value) => {
    expect(Uci.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual(['Invalid UCI move']);
  });
});
