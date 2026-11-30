import { describe, expect, it } from 'vitest';
import { START_EPD, type Epd } from './epd';
import type { Uci } from './uci';
import { epdAfterLine, legalUcis, playLine, playSan, playUci, sideToMove, toEpd, toStandardUci } from './position';

describe('position', () => {
  it('should normalise the start position', () => {
    expect(toEpd('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toEqual(START_EPD);
  });

  it('should drop an ep square with no legal ep capture', () => {
    expect(epdAfterLine(['e2e4'] as Uci[])).toEqual('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -');
  });

  it('should keep an ep square when the capture is legal', () => {
    expect(epdAfterLine(['e2e4', 'a7a6', 'e4e5', 'd7d5'] as Uci[])).toEqual(
      'rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6',
    );
  });

  it('should merge transpositions', () => {
    expect(epdAfterLine(['g1f3', 'g8f6', 'b1c3'] as Uci[])).toEqual(epdAfterLine(['b1c3', 'g8f6', 'g1f3'] as Uci[]));
  });

  it('should convert king-to-rook castling to standard uci', () => {
    const epd = epdAfterLine(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'] as Uci[]) as Epd;
    expect(toStandardUci(epd, 'e1h1')).toEqual('e1g1');
    expect(playUci(epd, 'e1g1')?.san).toEqual('O-O');
  });

  it('should play san and report the side', () => {
    expect(playSan(START_EPD, 'Nf3')).toEqual({
      uci: 'g1f3',
      san: 'Nf3',
      epdBefore: START_EPD,
      epdAfter: 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq -',
      side: 'white',
    });
  });

  it('should fail on illegal moves', () => {
    expect(playUci(START_EPD, 'e2e5')).toBeUndefined();
    expect(playLine(['e2e4', 'e2e4'] as Uci[])).toBeUndefined();
  });

  it('should list 20 legal moves at the start', () => {
    expect(legalUcis(START_EPD)).toHaveLength(20);
    expect(sideToMove(START_EPD)).toEqual('white');
  });
});
