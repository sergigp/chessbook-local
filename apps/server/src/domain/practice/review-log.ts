import { z } from 'zod';

export const ReviewOutcome = z.enum(['correct', 'wrong', 'hinted', 'revealed']);
export type ReviewOutcome = z.infer<typeof ReviewOutcome>;

/** One answer given during a practice session. */
export const ReviewLog = z.object({
  moveId: z.string().min(1),
  sessionId: z.string().min(1),
  outcome: ReviewOutcome,
  reviewedAt: z.iso.datetime(),
});
export type ReviewLog = z.infer<typeof ReviewLog>;
