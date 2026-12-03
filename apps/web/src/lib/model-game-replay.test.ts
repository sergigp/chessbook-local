import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import { Uci } from '@chessbook/domain/chess/uci';
import { modelGameMoves } from './model-game-moves';
import { clampPly, replayPosition, showsBackToPosition } from './model-game-replay';

const GAME = modelGameMoves('1. e4 e5 2. Nf3 *', [Uci.parse('e2e4'), Uci.parse('e7e5')]);

describe('replayPosition', () => {
  it('should open the game at the user position', () => {
    expect(replayPosition(GAME, undefined)).toEqual({
      ply: 2,
      total: 3,
      epd: epdAfterLine([Uci.parse('e2e4'), Uci.parse('e7e5')]),
      lastMove: 'e7e5',
    });
  });

  it('should show the chosen ply', () => {
    expect(replayPosition(GAME, 3)).toEqual({
      ply: 3,
      total: 3,
      epd: epdAfterLine([Uci.parse('e2e4'), Uci.parse('e7e5'), Uci.parse('g1f3')]),
      lastMove: 'g1f3',
    });
  });

  it('should show the start position at ply zero', () => {
    expect(replayPosition(GAME, 0)).toEqual({ ply: 0, total: 3, epd: START_EPD, lastMove: undefined });
  });

  it('should stop at the end of the game if the chosen ply is past it', () => {
    expect(replayPosition(GAME, 9)).toEqual(replayPosition(GAME, 3));
  });

  it('should show the start position while the game is not loaded', () => {
    expect(replayPosition(undefined, 4)).toEqual({ ply: 0, total: 0, epd: START_EPD, lastMove: undefined });
  });
});

describe('clampPly', () => {
  it('should keep the ply within the game', () => {
    expect([clampPly(-1, 3), clampPly(0, 3), clampPly(2, 3), clampPly(4, 3)]).toEqual([0, 0, 2, 3]);
  });
});

describe('showsBackToPosition', () => {
  it('should offer going back if the viewer moved away from the user position', () => {
    expect([showsBackToPosition(GAME, 0), showsBackToPosition(GAME, 3)]).toEqual([true, true]);
  });

  it('should not offer going back at the user position', () => {
    expect(showsBackToPosition(GAME, 2)).toEqual(false);
  });

  it('should not offer going back if the game opened at the start', () => {
    expect(showsBackToPosition({ ...GAME, startPly: 0 }, 2)).toEqual(false);
  });
});
