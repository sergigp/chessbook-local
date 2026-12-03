import { describe, expect, it } from 'vitest';
import { Square } from './square';

describe('Square', () => {
  it.each(['a1', 'e4', 'h8'])('should accept %s', (value) => {
    expect(Square.safeParse(value)).toEqual({ success: true, data: value });
  });

  it.each(['i1', 'a9', 'a0', 'E4', 'e', 'e44', ''])('should reject %j', (value) => {
    expect(Square.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual(['Invalid square']);
  });
});
