import { describe, expect, it } from 'vitest';
import { PracticeSessionId } from './practice-session-id';

describe('PracticeSessionId', () => {
  it.each(['a', 'id-1', 'white:e2e4', 'x'.repeat(64)])('should accept %s', (value) => {
    expect(PracticeSessionId.safeParse(value)).toEqual({ success: true, data: value });
  });

  it.each([
    ['', 'Too small: expected string to have >=1 characters'],
    ['x'.repeat(65), 'Too big: expected string to have <=64 characters'],
  ])('should reject %j', (value, message) => {
    expect(PracticeSessionId.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual([message]);
  });
});
