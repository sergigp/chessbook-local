import { describe, expect, it } from 'vitest';
import { toMoveRows } from './move-rows';

describe('toMoveRows', () => {
  it('should pair moves into numbered rows', () => {
    expect(toMoveRows(['e4', 'e5', 'Nf3'])).toEqual([
      {
        moveNumber: 1,
        white: { san: 'e4', ply: 1, placeholder: false },
        black: { san: 'e5', ply: 2, placeholder: false },
      },
      { moveNumber: 2, white: { san: 'Nf3', ply: 3, placeholder: false } },
    ]);
  });

  it('should append the placeholder for the move being asked', () => {
    expect(toMoveRows(['e4', 'e5', 'Nf3'], { placeholder: true })).toEqual([
      {
        moveNumber: 1,
        white: { san: 'e4', ply: 1, placeholder: false },
        black: { san: 'e5', ply: 2, placeholder: false },
      },
      {
        moveNumber: 2,
        white: { san: 'Nf3', ply: 3, placeholder: false },
        black: { san: '＿', ply: 4, placeholder: true },
      },
    ]);
  });

  it('should start a row with black if the line starts on black to move', () => {
    expect(toMoveRows(['e5', 'Nf3'], { startPly: 1 })).toEqual([
      { moveNumber: 1, black: { san: 'e5', ply: 2, placeholder: false } },
      { moveNumber: 2, white: { san: 'Nf3', ply: 3, placeholder: false } },
    ]);
  });

  it('should show only the placeholder for an empty line', () => {
    expect(toMoveRows([], { placeholder: true })).toEqual([
      { moveNumber: 1, white: { san: '＿', ply: 1, placeholder: true } },
    ]);
  });
});
