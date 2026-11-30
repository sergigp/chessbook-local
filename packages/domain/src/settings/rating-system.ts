import { z } from 'zod';

export const RatingSystem = z.enum(['lichess', 'chesscom', 'fide', 'uscf']);
export type RatingSystem = z.infer<typeof RatingSystem>;
