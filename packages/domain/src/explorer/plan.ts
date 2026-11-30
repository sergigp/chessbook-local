import { z } from 'zod';

export const Square = z.string().regex(/^[a-h][1-8]$/);

export const Plan = z.object({
  from: Square,
  to: Square,
  /** e.g. "White typically castles kingside" */
  text: z.string(),
  /** highlighted words of the sentence, e.g. "castles kingside" */
  emphasis: z.string(),
  frequency: z.number(),
});
export type Plan = z.infer<typeof Plan>;
