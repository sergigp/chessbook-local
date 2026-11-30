import type { Side } from '@chessbook/domain/chess/side';
import type { Badge } from '@chessbook/domain/explorer/badge';
import type { CandidateMove } from '@chessbook/domain/explorer/candidate-move';
import { evaluationCp, type Evaluation } from '@chessbook/domain/explorer/evaluation';

/** Eval loss (centipawns, mover's view) versus the best evaluated candidate that marks a move `?!`. */
export const DUBIOUS_LOSS_CP = 70;
/** Eval loss that marks a move `?`. */
export const MISTAKE_LOSS_CP = 150;
/** A hidden gem is rarer than this share of band games… */
export const HIDDEN_GEM_MAX_PROBABILITY = 0.03;
/** …has at least this many band games… */
export const HIDDEN_GEM_MIN_GAMES = 200;
/** …and scores at least this much better than the most popular move. */
export const HIDDEN_GEM_MIN_EDGE = 0.03;

const EPSILON = 1e-9;

/** Assigns `dubious` / `mistake` (eval loss) and `hidden-gem` badges, replacing any previous ones. */
export function withBadges(candidates: readonly CandidateMove[], mover: Side): CandidateMove[] {
  const evaluated = candidates.flatMap((candidate) =>
    candidate.evaluation ? [moverCp(candidate.evaluation, mover)] : [],
  );
  const bestCp = evaluated.length > 0 ? Math.max(...evaluated) : undefined;
  const popular = candidates.reduce<CandidateMove | undefined>(
    (best, candidate) => (!best || candidate.moveProbability > best.moveProbability ? candidate : best),
    undefined,
  );
  return candidates.map((candidate) => {
    const evalBadge = evaluationBadge(candidate, bestCp, mover);
    const badges: Badge[] = evalBadge ? [evalBadge] : isHiddenGem(candidate, popular) ? ['hidden-gem'] : [];
    return { ...candidate, badges };
  });
}

function evaluationBadge(candidate: CandidateMove, bestCp: number | undefined, mover: Side): Badge | undefined {
  if (!candidate.evaluation || bestCp === undefined) return undefined;
  const loss = bestCp - moverCp(candidate.evaluation, mover);
  if (loss >= MISTAKE_LOSS_CP) return 'mistake';
  if (loss >= DUBIOUS_LOSS_CP) return 'dubious';
  return undefined;
}

function isHiddenGem(candidate: CandidateMove, popular: CandidateMove | undefined): boolean {
  if (candidate.peerScore === undefined || popular?.peerScore === undefined) return false;
  return (
    candidate.moveProbability < HIDDEN_GEM_MAX_PROBABILITY &&
    candidate.games >= HIDDEN_GEM_MIN_GAMES &&
    candidate.peerScore >= popular.peerScore + HIDDEN_GEM_MIN_EDGE - EPSILON
  );
}

function moverCp(evaluation: Evaluation, mover: Side): number {
  return mover === 'white' ? evaluationCp(evaluation) : -evaluationCp(evaluation);
}
