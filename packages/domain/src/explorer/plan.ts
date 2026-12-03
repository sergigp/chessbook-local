import { z } from 'zod';
import { Square } from './square';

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
