import { z } from 'zod';
import { RepertoireDelta } from './repertoire-delta';

/** Answer to removing a move: `undoToken` restores it exactly, given only when a single move was removed. */
export const RemoveMoveResult = RepertoireDelta.extend({ undoToken: z.string().optional() });
export type RemoveMoveResult = z.infer<typeof RemoveMoveResult>;
