import { z } from 'zod';

export const GameSourceName = z.enum(['lichess', 'chesscom']);
export type GameSourceName = z.infer<typeof GameSourceName>;
