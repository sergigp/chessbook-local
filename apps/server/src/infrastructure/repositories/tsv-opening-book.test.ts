import { describe, expect, it } from 'vitest';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, playLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { loadTsvOpeningBook } from './tsv-opening-book';

describe('tsv opening book', () => {
  it('should name a position by its epd', async () => {
    const book = await loadTsvOpeningBook();

    expect(book.lookup(epdAfter(['e2e4', 'c7c5']))).toEqual({ eco: 'B20', name: 'Sicilian Defense' });
  });

  it('should name transpositions', async () => {
    const book = await loadTsvOpeningBook();

    expect(book.lookup(epdAfter(['g1f3', 'd7d5', 'd2d4']))).toEqual(book.lookup(epdAfter(['d2d4', 'd7d5', 'g1f3'])));
  });

  it('should leave unnamed positions undefined', async () => {
    const book = await loadTsvOpeningBook();

    expect(book.lookup(START_EPD)).toBeUndefined();
  });

  it('should name a line by its deepest named position', async () => {
    const book = await loadTsvOpeningBook();
    const line = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6', 'a2a3'] as Uci[];
    const epds = [START_EPD, ...(playLine(line) ?? []).map((move) => move.epdAfter)];

    expect(book.nameAlong(epds)).toEqual({ eco: 'C50', name: 'Italian Game: Giuoco Pianissimo, Normal' });
  });
});

function epdAfter(line: string[]): Epd {
  return epdAfterLine(line as Uci[]) as Epd;
}
