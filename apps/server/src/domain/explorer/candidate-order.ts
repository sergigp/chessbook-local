import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';

/** Most played in the band first; masters share breaks ties (e.g. moves never played in the band). */
export function sortCandidates(candidates: readonly CandidateMove[]): CandidateMove[] {
  return candidates.toSorted(
    (a, b) => b.moveProbability - a.moveProbability || b.masterShare - a.masterShare || b.games - a.games,
  );
}
