import { describe, expect, it } from 'vitest';
import { San } from './san';

describe('San', () => {
  it.each(['e4', 'Nf3', 'O-O', 'O-O-O', 'exd8=Q+', 'Qh4xe1#'])('should accept %s', (value) => {
    expect(San.safeParse(value)).toEqual({ success: true, data: value });
  });

  it.each([
    ['', 'Too small: expected string to have >=2 characters'],
    ['e', 'Too small: expected string to have >=2 characters'],
    ['Nbd7xe5+!!?', 'Too big: expected string to have <=10 characters'],
  ])('should reject %j', (value, message) => {
    expect(San.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual([message]);
  });
});
