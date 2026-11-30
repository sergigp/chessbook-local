import { describe, expect, it } from 'vitest';
import { parsePgnGames } from './parse-pgn-games';

describe('parsePgnGames', () => {
  it('should parse nested variations and comments', () => {
    const pgn = '[Event "Sicilian"]\n\n1. e4 { best by test } c5 (1... e5 2. Nf3 (2. Bc4) Nc6) 2. Nf3 *';

    expect(parsePgnGames(pgn)).toEqual([
      {
        headers: new Map([['Event', 'Sicilian']]),
        moves: [
          node(
            'e4',
            [node('c5', [node('Nf3')]), node('e5', [node('Nf3', [node('Nc6')]), node('Bc4')])],
            ['best by test'],
          ),
        ],
      },
    ]);
  });

  it('should parse every game', () => {
    const games = parsePgnGames('1. e4 *\n\n1. d4 d5 *\n\n[Event "empty"]\n\n*');

    expect(games.map((game) => game.moves.map((move) => move.san))).toEqual([['e4'], ['d4'], []]);
  });

  it('should strip embedded commands and empty comments', () => {
    const [game] = parsePgnGames('1. e4 { [%clk 0:03:00] } e5 { [%cal Gg1f3] develop\n  the   knight } *');

    expect(game?.moves).toEqual([node('e4', [node('e5', [], ['develop\nthe knight'])])]);
  });

  it('should normalise castling and drop annotations', () => {
    const [game] = parsePgnGames('1. e4!? e5?! 2. 0-0 *');

    expect(game?.moves).toEqual([node('e4', [node('e5', [node('O-O')])])]);
  });

  it('should parse nothing from an empty text', () => {
    expect(parsePgnGames('')).toEqual([]);
  });
});

function node(san: string, children: unknown[] = [], comments: string[] = []) {
  return { san, comments, children };
}
