import { z } from 'zod';

/** Game outcomes from White's point of view. */
export const Results = z.object({
  white: z.number().int().min(0),
  draws: z.number().int().min(0),
  black: z.number().int().min(0),
});
export type Results = z.infer<typeof Results>;

export const EMPTY_RESULTS: Results = { white: 0, draws: 0, black: 0 };

export function totalGames(results: Results): number {
  return results.white + results.draws + results.black;
}

/** Score (win=1, draw=0.5) for the given side, undefined without games. */
export function scoreFor(results: Results, side: 'white' | 'black'): number | undefined {
  const total = totalGames(results);
  if (total === 0) return undefined;
  const wins = side === 'white' ? results.white : results.black;
  return (wins + results.draws / 2) / total;
}
