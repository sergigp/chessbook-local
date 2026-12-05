import type { Side } from '@chessbook/domain/chess/side';
import { evaluationCp, type Evaluation } from '@chessbook/domain/explorer/evaluation';

/** `side` is at least `winningThreshold` pawns ahead; a mate for `side` counts, a mate against it never does. */
export function isWinningFor(evaluation: Evaluation, side: Side, winningThreshold: number): boolean {
  const sign = side === 'white' ? 1 : -1;
  return sign * evaluationCp(evaluation) >= winningThreshold * 100;
}

/** Index of the first evaluation winning for `side`; undefined when none (unknown evaluations never win). */
export function firstWinningIndex(
  evaluations: readonly (Evaluation | undefined)[],
  side: Side,
  winningThreshold: number,
): number | undefined {
  const index = evaluations.findIndex(
    (evaluation) => evaluation !== undefined && isWinningFor(evaluation, side, winningThreshold),
  );
  return index < 0 ? undefined : index;
}
