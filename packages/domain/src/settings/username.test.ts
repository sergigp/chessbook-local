import { describe, expect, it } from 'vitest';
import { Username } from './username';

describe('Username', () => {
  it('should trim a username', () => {
    expect(Username.safeParse('  hero_1-2 ')).toEqual({ success: true, data: 'hero_1-2' });
  });

  it.each(['a', 'my name', 'x'.repeat(41), 'héro'])('should reject %s', (value) => {
    expect(Username.safeParse(value).success).toEqual(false);
  });

  it('should explain an invalid character', () => {
    expect(Username.safeParse('my name').error?.issues.map((issue) => issue.message)).toEqual(['Invalid username']);
  });
});
