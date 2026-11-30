import { z } from 'zod';

export const RepertoireDelta = z.object({
  added: z.number().int(),
  removed: z.number().int(),
  /** more gaps remain to autofill (request was capped) */
  remaining: z.boolean().optional(),
});
export type RepertoireDelta = z.infer<typeof RepertoireDelta>;
