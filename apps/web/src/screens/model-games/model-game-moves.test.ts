import { describe, expect, it } from 'vitest';
import type { Uci } from '@chessbook/domain/chess/uci';
import { modelGameMoves } from './model-game-moves';

const PGN = `[Event "Test"]
[White "Carlsen, Magnus"]
[Black "Caruana, Fabiano"]
[Result "1-0"]

1. Nf3 Nf6 2. e4 e5 3. Nc3 Nc6 { a comment } (3... Bb4 4. a3) 4. Bb5 1-0`;

describe('modelGameMoves', () => {
  it('should play the main line and find where it transposes into the line', () => {
    const { moves, startPly } = modelGameMoves(PGN, ['e2e4', 'e7e5', 'g1f3', 'g8f6'] as Uci[]);
    expect({ sans: moves.map((move) => move.san), ucis: moves.map((move) => move.uci), startPly }).toEqual({
      sans: ['Nf3', 'Nf6', 'e4', 'e5', 'Nc3', 'Nc6', 'Bb5'],
      ucis: ['g1f3', 'g8f6', 'e2e4', 'e7e5', 'b1c3', 'b8c6', 'f1b5'],
      startPly: 4,
    });
  });

  it('should start at the line length when the game never reaches the position', () => {
    expect(modelGameMoves(PGN, ['d2d4', 'd7d5'] as Uci[]).startPly).toEqual(2);
  });

  it('should return no moves for an empty PGN', () => {
    expect(modelGameMoves('', [])).toEqual({ moves: [], startPly: 0 });
  });
});
