import { describe, expect, it } from 'vitest';
import { removedMovesMessage } from './move-removal';

describe('removedMovesMessage', () => {
  it('should count the moves removed after the move', () => {
    expect([removedMovesMessage('Nf3', 1), removedMovesMessage('Nf3', 2), removedMovesMessage('Nf3', 4)]).toEqual([
      'Removed Nf3',
      'Removed Nf3 and 1 move after it',
      'Removed Nf3 and 3 moves after it',
    ]);
  });
});
