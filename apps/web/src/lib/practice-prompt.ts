import type { Side } from '@chessbook/domain/chess/side';

/** "Play your first move…" until the user has a move of their own on the board, then "Play the correct move…". */
export function promptText(plies: number, side: Side): string {
  const firstMovePly = side === 'white' ? 0 : 1;
  return plies <= firstMovePly ? 'Play your first move on the board.' : 'Play the correct move on the board.';
}
