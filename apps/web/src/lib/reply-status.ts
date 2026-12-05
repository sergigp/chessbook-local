import type { Uci } from '@chessbook/domain/chess/uci';

/** How an opponent reply stands in the repertoire. */
export type ReplyStatus = 'prepared' | 'gap' | 'rare' | 'optional';

/** What deciding a reply's status needs to know of it. */
export interface ReplyCandidate {
  readonly uci: Uci;
  readonly moveProbability: number;
}

/**
 * Prepared when answered; a gap when reaching it is likely enough to need an answer (or unknown); rare otherwise;
 * unanswered replies are `optional` once the line has ended.
 */
export function replyStatus(
  candidate: ReplyCandidate,
  answered: ReadonlySet<string>,
  incidence: number | undefined,
  threshold: number | undefined,
  lineEnded?: boolean,
): ReplyStatus {
  if (answered.has(candidate.uci)) return 'prepared';
  if (lineEnded) return 'optional';
  if (incidence === undefined || threshold === undefined) return 'gap';
  return incidence * candidate.moveProbability >= threshold ? 'gap' : 'rare';
}
