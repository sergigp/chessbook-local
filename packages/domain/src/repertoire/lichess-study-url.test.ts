import { describe, expect, it } from 'vitest';
import { isLichessStudyUrl } from './lichess-study-url';

describe('isLichessStudyUrl', () => {
  it.each([
    'https://lichess.org/study/AbCd1234',
    ' https://lichess.org/study/AbCd1234/XyZ98765 ',
    'https://www.lichess.org/study/AbCd1234/',
    'http://lichess.org/study/AbCd1234#last',
    'https://lichess.org/study/AbCd1234?x=1',
  ])('should accept %s', (url) => {
    expect(isLichessStudyUrl(url)).toEqual(true);
  });

  it.each([
    'https://lichess.org/abc',
    'https://lichess.org/study/short',
    'https://lichess.org/study/AbCd12345',
    'https://lichess.org/study/AbCd1234/XyZ98765/extra',
    'https://evil.org/lichess.org/study/AbCd1234',
    'https://lichess.org.evil.com/study/AbCd1234',
    'lichess.org/study/AbCd1234',
    '',
  ])('should reject %s', (url) => {
    expect(isLichessStudyUrl(url)).toEqual(false);
  });
});
