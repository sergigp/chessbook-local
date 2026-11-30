import { z } from 'zod';

/** 0–100 each, total out of 300. */
export const RepertoireStats = z.object({
  effectiveness: z.number(),
  soundness: z.number(),
  learnability: z.number(),
  total: z.number(),
});
export type RepertoireStats = z.infer<typeof RepertoireStats>;
