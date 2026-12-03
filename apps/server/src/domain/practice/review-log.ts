import { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { z } from 'zod';

export const ReviewOutcome = z.enum(['correct', 'wrong', 'hinted', 'revealed']);
export type ReviewOutcome = z.infer<typeof ReviewOutcome>;

/** One answer given during a practice session. */
export const ReviewLog = z.object({
  moveId: RepertoireMoveId,
  sessionId: PracticeSessionId,
  outcome: ReviewOutcome,
  reviewedAt: z.iso.datetime(),
});
export type ReviewLog = z.infer<typeof ReviewLog>;
