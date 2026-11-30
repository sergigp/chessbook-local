import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import type { MoveCharacteristics } from './move-characteristics';

export const MIN_AUTOFILL_GAMES = 50;
/** a `?` move (eval loss ≥ 150 cp) is never chosen */
export const BLUNDER_LOSS = 150;

/**
 * Picks the move to save at an own-turn gap: candidates with ≥ 50 games and no `?`, scored by the weighted sum of
 * min-max normalised effectiveness (peer score), soundness (−eval loss) and learnability (band popularity + masters
 * share). Unknown values are neutral (0.5). Ties go to the more played move.
 */
export function chooseAutofillMove(
  candidates: readonly MoveCharacteristics[],
  weights: AutofillWeights,
): MoveCharacteristics | undefined {
  const eligible = candidates.filter(
    (candidate) => candidate.games >= MIN_AUTOFILL_GAMES && !((candidate.evalLoss ?? 0) >= BLUNDER_LOSS),
  );
  const effectiveness = normalise(eligible.map((candidate) => candidate.peerScore));
  const soundness = normalise(eligible.map((candidate) => mapDefined(candidate.evalLoss, (loss) => -loss)));
  const learnability = normalise(eligible.map((candidate) => candidate.moveProbability + candidate.masterShare));
  const scored = eligible.map((candidate, index) => ({
    candidate,
    score:
      weights.effectiveness * (effectiveness[index] ?? 0.5) +
      weights.soundness * (soundness[index] ?? 0.5) +
      weights.learnability * (learnability[index] ?? 0.5),
  }));
  return scored.toSorted((a, b) => b.score - a.score || b.candidate.games - a.candidate.games)[0]?.candidate;
}

function normalise(values: readonly (number | undefined)[]): number[] {
  const known = values.filter((value) => value !== undefined);
  const min = Math.min(...known);
  const max = Math.max(...known);
  return values.map((value) => (value === undefined || max === min ? 0.5 : (value - min) / (max - min)));
}

function mapDefined<T, U>(value: T | undefined, map: (value: T) => U): U | undefined {
  return value === undefined ? undefined : map(value);
}
