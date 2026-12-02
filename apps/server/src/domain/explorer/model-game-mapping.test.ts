import { describe, expect, it } from 'vitest';
import type { Uci } from '@chessbook/domain/chess/uci';
import { modelGameFromPgn, modelGameFromTopGame } from './model-game-mapping';

const URL = 'https://lichess.org/import/master/abc/white';

describe('modelGameFromTopGame', () => {
  it.each([
    ['white', '1-0'],
    ['black', '0-1'],
    [undefined, '1/2-1/2'],
  ] as const)('should map a %s win to %s', (winner, result) => {
    const game = {
      id: 'abc',
      uci: 'e2e4' as Uci,
      white: 'Carlsen',
      black: 'Caruana',
      whiteRating: 2850,
      year: 2024,
      winner,
    };

    expect(modelGameFromTopGame(game)).toEqual({
      id: 'abc',
      white: 'Carlsen',
      black: 'Caruana',
      whiteRating: 2850,
      blackRating: undefined,
      year: 2024,
      result,
      url: URL,
    });
  });
});

describe('modelGameFromPgn', () => {
  it('should read the players, ratings, year and result from the tags', () => {
    const pgn = [
      '[Event "Candidates"]',
      '[White "Carlsen, M."]',
      '[Black "Caruana, F."]',
      '[WhiteElo "2850"]',
      '[BlackElo "2820"]',
      '[Date "2024.04.05"]',
      '[Result "0-1"]',
      '',
      '1. e4 e5 0-1',
    ].join('\n');

    expect(modelGameFromPgn('abc', pgn)).toEqual({
      id: 'abc',
      white: 'Carlsen, M.',
      black: 'Caruana, F.',
      whiteRating: 2850,
      blackRating: 2820,
      year: 2024,
      result: '0-1',
      url: URL,
      pgn,
    });
  });

  it('should fall back for missing or malformed tags', () => {
    const pgn = ['[WhiteElo "-"]', '[BlackElo ""]', '[Date "????.??.??"]', '[Result "*"]', '', '1. e4 *'].join('\n');

    expect(modelGameFromPgn('abc', pgn)).toMatchObject({
      white: '?',
      black: '?',
      whiteRating: undefined,
      blackRating: undefined,
      year: undefined,
      result: '1/2-1/2',
    });
  });

  it('should only read tags on lines of their own', () => {
    const pgn = ['[White "Carlsen"]', '{ [Black "Caruana"] } 1. e4', '[Result "1-0"] trailing'].join('\n');

    expect(modelGameFromPgn('abc', pgn)).toMatchObject({ white: 'Carlsen', black: '?', result: '1/2-1/2' });
  });
});
