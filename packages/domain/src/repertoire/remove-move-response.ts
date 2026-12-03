import { z } from 'zod';

/** Answer to removing a move: `undoToken` restores it exactly, given only when a single move was removed. */
export const RemoveMoveResponse = z.object({
  added: z.number().int(),
  removed: z.number().int(),
  undoToken: z.string().optional(),
});
export type RemoveMoveResponse = z.infer<typeof RemoveMoveResponse>;
