import type { ImportOutcome } from './import-outcome';

/** Why an import added no move: PGN imports add both sides, so either everything is known or the rest was skipped. */
export function noNewMovesExplanation(outcome: ImportOutcome): string {
  if (outcome.kind === 'games') return 'No move reached the minimum number of games. Try a lower minimum.';
  return outcome.report.errors.length === 0
    ? 'Every move in this PGN is already in your repertoire.'
    : 'Every move that could be read is already in your repertoire. The problems below list the games and lines that were skipped.';
}
