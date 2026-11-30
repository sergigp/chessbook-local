import { describe, expect, it } from 'vitest';
import { LichessStudy } from './lichess-study';

describe('LichessStudy', () => {
  it('should parse a study url', () => {
    expect(LichessStudy.safeParse('https://lichess.org/study/AbCd1234')).toEqual({
      success: true,
      data: { url: 'https://lichess.org/study/AbCd1234', studyId: 'AbCd1234', chapterId: undefined },
    });
  });

  it('should parse a chapter url', () => {
    expect(LichessStudy.safeParse(' https://lichess.org/study/AbCd1234/XyZ98765 ')).toEqual({
      success: true,
      data: { url: 'https://lichess.org/study/AbCd1234/XyZ98765', studyId: 'AbCd1234', chapterId: 'XyZ98765' },
    });
  });

  it.each(['https://www.lichess.org/study/AbCd1234/', 'http://lichess.org/study/AbCd1234#last'])(
    'should accept %s',
    (url) => {
      expect(LichessStudy.safeParse(url).data?.studyId).toEqual('AbCd1234');
    },
  );

  it.each([
    'https://lichess.org/AbCd1234',
    'https://lichess.org/study/short',
    'https://lichess.org/study/AbCd1234/XyZ98765/extra',
    'https://evil.org/study/AbCd1234',
    'https://lichess.org.evil.com/study/AbCd1234',
    'lichess.org/study/AbCd1234',
    '',
  ])('should reject %s', (url) => {
    expect(LichessStudy.safeParse(url).error?.issues.map((issue) => issue.message)).toEqual([
      'Invalid Lichess study URL',
    ]);
  });
});
