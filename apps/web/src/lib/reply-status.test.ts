import { describe, expect, it } from 'vitest';
import type { Uci } from '@chessbook/domain/chess/uci';
import { replyStatus } from './reply-status';

describe('replyStatus', () => {
  it('should classify replies by whether they need an answer', () => {
    const answered = new Set(['e7e5']);
    expect([
      replyStatus(reply('e7e5', 0.5), answered, 1, 1 / 150),
      replyStatus(reply('c7c5', 0.2), answered, 1, 1 / 150),
      replyStatus(reply('a7a6', 0.001), answered, 1, 1 / 150),
      replyStatus(reply('a7a6', 0.001), answered, undefined, 1 / 150),
    ]).toEqual(['prepared', 'gap', 'rare', 'gap']);
  });

  it('should mark an unanswered reply optional once the line has ended', () => {
    const answered = new Set(['e7e5']);
    expect([
      replyStatus(reply('e7e5', 0.5), answered, 1, 1 / 150, true),
      replyStatus(reply('c7c5', 0.2), answered, 1, 1 / 150, true),
      replyStatus(reply('a7a6', 0.001), answered, undefined, undefined, true),
    ]).toEqual(['prepared', 'optional', 'optional']);
  });
});

function reply(uci: string, moveProbability: number) {
  return { uci: uci as Uci, moveProbability };
}
