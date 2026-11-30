import { describe, expect, it } from 'vitest';
import { Epd, START_EPD, epdToFen } from './epd';

describe('Epd', () => {
  it('should accept the start position', () => {
    expect(Epd.safeParse(START_EPD)).toEqual({ success: true, data: START_EPD });
  });

  it('should accept an ep square and partial castling rights', () => {
    const epd = 'rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w Kq d6';
    expect(Epd.safeParse(epd)).toEqual({ success: true, data: epd });
  });

  it.each([
    ['a full fen with clocks', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
    ['an invalid side', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq -'],
    ['an invalid ep rank', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e4'],
    ['invalid piece letters', 'rnbqkbnx/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'],
    ['an empty string', ''],
  ])('should reject %s', (_, value) => {
    expect(Epd.safeParse(value).error?.issues.map((issue) => issue.message)).toEqual(['Invalid EPD']);
  });

  it('should add clocks to build a fen', () => {
    expect(epdToFen(START_EPD)).toEqual('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  });
});
