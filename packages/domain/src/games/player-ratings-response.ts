import { z } from 'zod';

/** A player's current ratings on a game site, per time control it has one for. */
export const PlayerRatingsResponse = z.object({
  bullet: z.number().int().optional(),
  blitz: z.number().int().optional(),
  rapid: z.number().int().optional(),
  classical: z.number().int().optional(),
});
export type PlayerRatingsResponse = z.infer<typeof PlayerRatingsResponse>;
