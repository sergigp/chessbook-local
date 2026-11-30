import { z } from 'zod';

export const SessionSummary = z.object({
  practiced: z.number().int(),
  correct: z.number().int(),
  /** 0..1 first-try accuracy */
  accuracy: z.number(),
  /** 0..1 mastery after the session (scope of the session) */
  mastery: z.number(),
  nextDueAt: z.iso.datetime().optional(),
});
export type SessionSummary = z.infer<typeof SessionSummary>;
