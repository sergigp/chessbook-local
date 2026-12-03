import { z } from 'zod';

export const GameOutcome = z.enum(['win', 'loss', 'draw']);
export type GameOutcome = z.infer<typeof GameOutcome>;
