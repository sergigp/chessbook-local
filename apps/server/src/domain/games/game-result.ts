import { z } from 'zod';

export const GameResult = z.enum(['1-0', '0-1', '1/2-1/2']);
export type GameResult = z.infer<typeof GameResult>;
