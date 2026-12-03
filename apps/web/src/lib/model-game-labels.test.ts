import { describe, expect, it } from 'vitest';
import type { ModelGame } from '@chessbook/domain/explorer/model-game';
import { modelGamesHeading, resultLabel, shortName } from './model-game-labels';

describe('modelGamesHeading', () => {
  it('should title the list if no game is open', () => {
    expect(modelGamesHeading(undefined)).toEqual({
      title: 'Model games',
      subtitle: 'Master games that reached this position',
    });
  });

  it('should title the open game with its players, year and result', () => {
    expect(modelGamesHeading(aModelGame())).toEqual({ title: 'Carlsen vs Caruana', subtitle: '2019, Draw' });
  });

  it('should leave the year out if unknown', () => {
    expect(modelGamesHeading(aModelGame({ year: undefined, result: '1-0' }))).toEqual({
      title: 'Carlsen vs Caruana',
      subtitle: 'White won',
    });
  });
});

describe('resultLabel', () => {
  it('should name each result', () => {
    expect([resultLabel('1-0'), resultLabel('0-1'), resultLabel('1/2-1/2')]).toEqual([
      'White won',
      'Black won',
      'Draw',
    ]);
  });
});

describe('shortName', () => {
  it('should keep the surname', () => {
    expect([shortName('Carlsen, M.'), shortName(' Caruana , Fabiano')]).toEqual(['Carlsen', 'Caruana']);
  });

  it('should keep the whole name if it has no surname part', () => {
    expect([shortName('Magnus Carlsen'), shortName(', M.')]).toEqual(['Magnus Carlsen', ', M.']);
  });
});

function aModelGame(overrides: Partial<ModelGame> = {}): ModelGame {
  return {
    id: 'g1',
    white: 'Carlsen, M.',
    black: 'Caruana, F.',
    whiteRating: 2835,
    blackRating: 2832,
    year: 2019,
    result: '1/2-1/2',
    url: 'https://lichess.org/g1',
    ...overrides,
  };
}
