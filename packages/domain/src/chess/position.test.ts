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

  it('should drop castling rights once the king moves', () => {
    expect(epdAfterLine(['e2e4', 'e7e5', 'e1e2'] as Uci[])).toEqual(
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPPKPPP/RNBQ1BNR b kq -',
    );
  });

  it('should play and list promotions', () => {
    const epd = toEpd('8/P7/8/8/8/8/8/k6K w - - 0 1') as Epd;
    expect(legalUcis(epd).filter((uci) => uci.startsWith('a7'))).toEqual(['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n']);
    expect(playUci(epd, 'a7a8n')?.san).toEqual('a8=N');
    expect(playSan(epd, 'a8=Q+')?.uci).toEqual('a7a8q');
  });

  it('should play a line from a given position', () => {
    const from = epdAfterLine(['e2e4'] as Uci[]) as Epd;
    expect(playLine(['e7e5'] as Uci[], from)?.map((move) => move.san)).toEqual(['e5']);
  });

  it('should fail on invalid input', () => {
    expect(toEpd('not a fen')).toBeUndefined();
    expect(toEpd('8/8/8/8/8/8/8/8 w - - 0 1')).toBeUndefined();
    expect(playUci(START_EPD, 'nonsense')).toBeUndefined();
    expect(playSan(START_EPD, 'Ke2')).toBeUndefined();
    expect(epdAfterLine(['e2e5'] as Uci[])).toBeUndefined();
    expect(legalUcis('garbage' as Epd)).toEqual([]);
  });

  it('should normalise a fen with surrounding whitespace', () => {
    expect(toEpd('  rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR   w KQkq - 0 1 ')).toEqual(START_EPD);
  });

  it('should list the legal moves at the start, white to move', () => {
    const pawns = [...'abcdefgh'].flatMap((file) => [`${file}2${file}3`, `${file}2${file}4`]);
    const knights = ['b1a3', 'b1c3', 'g1f3', 'g1h3'];

    expect([legalUcis(START_EPD).toSorted(), sideToMove(START_EPD)]).toEqual([
      [...pawns, ...knights].toSorted(),
      'white',
    ]);
  });

  it('should list castling once, as standard uci', () => {
    const epd = toEpd('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1') as Epd;

    const castles = legalUcis(epd).filter(
      (uci) => uci.startsWith('e1') && ['a1', 'c1', 'g1', 'h1'].includes(uci.slice(2)),
    );

    expect(castles.toSorted()).toEqual(['e1c1', 'e1g1']);
  });

  it('should convert queenside king-to-rook castling to standard uci', () => {
    const epd = toEpd('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1') as Epd;

    expect([toStandardUci(epd, 'e1a1'), playUci(epd, 'e1a1')?.san]).toEqual(['e1c1', 'O-O-O']);
  });

  it('should not take a king capturing a rook for castling', () => {
    const epd = toEpd('k7/8/8/8/8/8/8/3rK3 w - - 0 1') as Epd;

    expect(playUci(epd, 'e1d1')).toMatchObject({ uci: 'e1d1', san: 'Kxd1' });
  });

  it('should list the promotions of black', () => {
    const epd = toEpd('K6k/8/8/8/8/8/p7/8 b - - 0 1') as Epd;

    expect(legalUcis(epd).filter((uci) => uci.startsWith('a2'))).toEqual(['a2a1q', 'a2a1r', 'a2a1b', 'a2a1n']);
  });

  it('should refuse a drop', () => {
    expect(playUci(START_EPD, 'Q@e4')).toBeUndefined();
  });
});
