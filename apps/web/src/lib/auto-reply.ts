import type { Uci } from '@chessbook/domain/chess/uci';
import { replyStatus, type ReplyCandidate } from './reply-status';

/** How long the builder shows my move before playing the opponent's reply. */
export const AUTO_REPLY_MS = 300;

/**
 * The opponent reply to auto-play after one of my moves: the most likely reply still needing an answer, else the most
 * likely reply. Candidates are sorted by probability. Undefined when no reply is known; undefined once the line has
 * ended.
 */
export function chooseAutoReply(
  candidates: readonly ReplyCandidate[],
  answered: ReadonlySet<string>,
  incidence: number | undefined,
  threshold: number | undefined,
  lineEnded?: boolean,
): Uci | undefined {
  if (lineEnded) return undefined;
  const needed = candidates.find((candidate) => replyStatus(candidate, answered, incidence, threshold) === 'gap');
  return (needed ?? candidates[0])?.uci;
}
