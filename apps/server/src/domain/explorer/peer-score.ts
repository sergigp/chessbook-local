import type { Side } from '@chessbook/domain/chess/side';
import { scoreFor, type Results } from '@chessbook/domain/explorer/results';

/** Score (win 1, draw ½) of the side that played the move, from the band games after it. Undefined without games. */
export function peerScore(results: Results, mover: Side): number | undefined {
  return scoreFor(results, mover);
}
