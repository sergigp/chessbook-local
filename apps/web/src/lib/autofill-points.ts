import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';

/** Points the user shares between the three autofill criteria. */
export const AUTOFILL_POINTS = 6;

export const DEFAULT_WEIGHTS: AutofillWeights = { effectiveness: 2, soundness: 2, learnability: 2 };

/** Points still to assign; an autofill starts only at 0. */
export function pointsLeft(weights: AutofillWeights): number {
  return AUTOFILL_POINTS - weights.effectiveness - weights.soundness - weights.learnability;
}
