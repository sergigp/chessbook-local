import { z } from 'zod';

export const SyncReport = z.object({
  fetched: z.number().int(),
  added: z.number().int(),
  mistakes: z.number().int(),
  gaps: z.number().int(),
  errors: z.array(z.string()),
});
export type SyncReport = z.infer<typeof SyncReport>;
