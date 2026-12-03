import { describe, expect, it } from 'vitest';
import { GameId } from './game-id';

describe('GameId', () => {
  it.each(['lichess:abcd1234', 'chesscom:123456789', 'x'.repeat(200)])('should accept %s', (value) => {
    expect(GameId.safeParse(value)).toEqual({ success: true, data: value });
  });

  it.each([
    ['', 'Too small: expected string to have >=1 characters'],
    ['x'.repeat(201), 'Too big: expected string to have <=200 characters'],
  ])('should reject %j', (value, message) => {
    expect(GameId.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual([message]);
  });
});
