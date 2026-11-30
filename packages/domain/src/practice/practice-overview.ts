import { z } from 'zod';

export const PracticeOverview = z.object({
  dueCount: z.number().int(),
  practicedToday: z.number().int(),
  dailyGoal: z.number().int(),
  streak: z.number().int(),
  nextDueAt: z.iso.datetime().optional(),
});
export type PracticeOverview = z.infer<typeof PracticeOverview>;
