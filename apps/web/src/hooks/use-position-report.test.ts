import { describe, expect, it } from 'vitest';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { PositionReport } from '@chessbook/domain/explorer/position-report';
import { isStreaming } from './use-position-report';

describe('position report polling', () => {
  it('should keep streaming while only the position evaluation is pending', () => {
    expect([
      isStreaming(report({})),
      isStreaming(report({ pending: true })),
      isStreaming(report({ evaluationPending: true })),
    ]).toEqual([false, true, true]);
  });
});

function report(overrides: Partial<PositionReport>): PositionReport {
  const empty = { white: 0, draws: 0, black: 0 };
  return {
    epd: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -' as Epd,
    line: [],
    sanLine: [],
    sideToMove: 'white',
    myTurn: true,
    results: empty,
    masterResults: empty,
    evaluationPending: false,
    savedMoves: [],
    candidates: [],
    pending: false,
    ...overrides,
  };
}
