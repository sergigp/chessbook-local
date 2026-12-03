import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { boardFenAfter, describeBoard, gestureToUci, isPromotion, moveKind } from './board-position';

const ITALIAN_CASTLE_READY = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -';

describe('board position', () => {
  it('should describe the start position for chessground', () => {
    const board = describeBoard(START_EPD);
    expect({
      fen: board?.fen,
      turnColor: board?.turnColor,
      check: board?.check,
      knight: board?.dests.get('g1'),
      pieces: board?.dests.size,
    }).toEqual({
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR',
      turnColor: 'white',
      check: false,
      knight: ['f3', 'h3'],
      pieces: 10,
    });
  });

  it('should turn both castling gestures into standard uci', () => {
    expect([
      gestureToUci(ITALIAN_CASTLE_READY, 'e1', 'g1'),
      gestureToUci(ITALIAN_CASTLE_READY, 'e1', 'h1'),
      gestureToUci(ITALIAN_CASTLE_READY, 'e1', 'e3'),
    ]).toEqual(['e1g1', 'e1g1', undefined]);
  });

  it('should detect promotions', () => {
    const epd = '8/P6k/8/8/8/8/6p1/K7 w - -';
    expect([
      isPromotion(epd, 'a7', 'a8'),
      isPromotion(epd, 'a1', 'a2'),
      gestureToUci(epd, 'a7', 'a8', 'knight'),
    ]).toEqual([true, false, 'a7a8n']);
  });

  it('should classify moves for sounds', () => {
    const scandinavian = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -';
    expect([
      moveKind(START_EPD, 'e2e4'),
      moveKind(scandinavian, 'e4d5'),
      moveKind(scandinavian, 'f1b5'),
      moveKind('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq -', 'e1g1'),
      moveKind(START_EPD, 'e2e5'),
    ]).toEqual(['move', 'capture', 'check', 'castle', undefined]);
  });

  it('should compute the board after a move', () => {
    expect(boardFenAfter(START_EPD, 'e2e4')).toEqual('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
  });
});
