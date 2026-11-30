import { z } from 'zod';

const Points = z.number().int().min(0).max(6);

export const AutofillWeights = z
  .object({ effectiveness: Points, soundness: Points, learnability: Points })
  .refine((w) => w.effectiveness + w.soundness + w.learnability === 6, 'Assign exactly 6 points');
export type AutofillWeights = z.infer<typeof AutofillWeights>;
