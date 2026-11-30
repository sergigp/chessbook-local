import { z } from 'zod';

export const ModelGame = z.object({
  id: z.string(),
  white: z.string(),
  black: z.string(),
  whiteRating: z.number().int().optional(),
  blackRating: z.number().int().optional(),
  year: z.number().int().optional(),
  result: z.enum(['1-0', '0-1', '1/2-1/2']),
  url: z.string(),
  /** PGN of the whole game, when fetched */
  pgn: z.string().optional(),
});
export type ModelGame = z.infer<typeof ModelGame>;
