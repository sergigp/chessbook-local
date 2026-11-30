import type { RepertoireStats } from '@chessbook/domain/repertoire/repertoire-stats';
import type { MoveCharacteristics } from './move-characteristics';

/** An own move with its incidence (weight) and what is known about it. */
export interface WeightedMove {
  readonly incidence: number;
  readonly characteristics: MoveCharacteristics;
}

/** eval loss at which soundness reaches 0 */
const SOUNDNESS_FLOOR_LOSS = 300;

/**
 * Incidence-weighted averages over own moves, each 0–100: effectiveness = peer score, soundness = 1 − loss/300 cp,
 * learnability = mean of band popularity and masters share. Each average uses the moves with data for it (0 when
 * none); total = sum (out of 300). Undefined when no move has explorer data.
 */
export function repertoireStatistics(moves: readonly WeightedMove[]): RepertoireStats | undefined {
  if (moves.length === 0) return undefined;
  const effectiveness = percent(weightedAverage(moves, (move) => move.peerScore));
  const soundness = percent(
    weightedAverage(moves, (move) =>
      move.evalLoss === undefined ? undefined : Math.max(0, 1 - move.evalLoss / SOUNDNESS_FLOOR_LOSS),
    ),
  );
  const learnability = percent(weightedAverage(moves, (move) => (move.moveProbability + move.masterShare) / 2));
  return { effectiveness, soundness, learnability, total: effectiveness + soundness + learnability };
}

function percent(value: number | undefined): number {
  return Math.round((value ?? 0) * 100);
}

function weightedAverage(
  moves: readonly WeightedMove[],
  value: (move: MoveCharacteristics) => number | undefined,
): number | undefined {
  const known = moves.flatMap((move) => {
    const score = value(move.characteristics);
    return score === undefined ? [] : [{ weight: move.incidence, score }];
  });
  if (known.length === 0) return undefined;
  const totalWeight = known.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight === 0) return known.reduce((sum, item) => sum + item.score, 0) / known.length;
  return known.reduce((sum, item) => sum + item.weight * item.score, 0) / totalWeight;
}
