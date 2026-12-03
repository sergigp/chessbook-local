import { describe, expect, it } from 'vitest';
import { promptText } from './practice-prompt';

describe('promptText', () => {
  it('should ask for the first move until the user has played one', () => {
    expect([promptText(0, 'white'), promptText(2, 'white'), promptText(1, 'black'), promptText(3, 'black')]).toEqual([
      'Play your first move on the board.',
      'Play the correct move on the board.',
      'Play your first move on the board.',
      'Play the correct move on the board.',
    ]);
  });
});
