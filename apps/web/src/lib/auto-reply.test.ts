import { describe, expect, it } from 'vitest';
import type { Uci } from '@chessbook/domain/chess/uci';
import { chooseAutoReply } from './auto-reply';

describe('chooseAutoReply', () => {
  it('should auto-play the most likely reply still needing an answer', () => {
    const candidates = [reply('e7e5', 0.46), reply('c7c5', 0.17), reply('e7e6', 0.09)];
    expect([
      chooseAutoReply(candidates, new Set(), 1, 1 / 150),
      chooseAutoReply(candidates, new Set(['e7e5']), 1, 1 / 150),
      chooseAutoReply(candidates, new Set(['e7e5', 'c7c5', 'e7e6']), 1, 1 / 150),
      chooseAutoReply([], new Set(), 1, 1 / 150),
    ]).toEqual(['e7e5', 'c7c5', 'e7e5', undefined]);
  });

  it('should not choose a reply once the line has ended', () => {
    const candidates = [reply('e7e5', 0.46), reply('c7c5', 0.17)];
    expect(chooseAutoReply(candidates, new Set(), 1, 1 / 150, true)).toBeUndefined();
  });
});

function reply(uci: string, moveProbability: number) {
  return { uci: uci as Uci, moveProbability };
}
