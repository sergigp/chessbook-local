import { z } from 'zod';

export const ImportReport = z.object({
  gamesRead: z.number().int(),
  movesAdded: z.number().int(),
  conflicts: z.number().int(),
  errors: z.array(z.string()),
});
export type ImportReport = z.infer<typeof ImportReport>;
