import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Chessboard } from './chessboard';
import { REJECTION_MS } from '../../lib/rejection';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -';

function whitePawnSquares(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('piece.white.pawn'))
    .map((piece) => (piece as HTMLElement & { cgKey: string }).cgKey)
    .sort();
}

describe('Chessboard', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('should follow later positions if the rejected move is cleared before it is taken back', () => {
    const ended: string[] = [];
    const onRejectionEnd = () => ended.push('end');
    const { container, rerender } = render(
      <Chessboard epd={START} sound={false} rejectedMove={{ uci: 'h2h4', key: 1 }} onRejectionEnd={onRejectionEnd} />,
    );
    rerender(<Chessboard epd={START} sound={false} onRejectionEnd={onRejectionEnd} />);
    rerender(<Chessboard epd={AFTER_E4} sound={false} lastMove="e2e4" onRejectionEnd={onRejectionEnd} />);
    act(() => vi.advanceTimersByTime(REJECTION_MS * 2));

    expect({ pawns: whitePawnSquares(container), ended }).toEqual({
      pawns: ['a2', 'b2', 'c2', 'd2', 'e4', 'f2', 'g2', 'h2'],
      ended: [],
    });
  });
});
