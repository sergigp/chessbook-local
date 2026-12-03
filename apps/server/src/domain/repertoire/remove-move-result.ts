import { z } from 'zod';

/** Outcome of removing a move: `undoToken` restores it exactly, given only when a single move was removed. */
export const RemoveMoveResult = z.object({
  added: z.number().int(),
  removed: z.number().int(),
  undoToken: z.string().optional(),
});
export type RemoveMoveResult = z.infer<typeof RemoveMoveResult>;
