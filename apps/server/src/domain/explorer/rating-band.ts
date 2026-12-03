import { z } from 'zod';
import type { Settings } from '@chessbook/domain/settings/settings';

/** Lichess explorer filter derived from the user's rating. `key` identifies it in caches. */
export const RatingBand = z.object({
  ratings: z.array(z.number().int()).readonly(),
  speeds: z.array(z.string()).readonly(),
  key: z.string(),
});
export type RatingBand = z.infer<typeof RatingBand>;

const BUCKETS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500] as const;

export function ratingBandFor(settings: Pick<Settings, 'rating' | 'ratingSystem' | 'timeControl'>): RatingBand {
  const lichess = toLichessRating(settings.rating, settings.ratingSystem);
  const ratings = bucketsAround(lichess);
  const speeds = speedsFor(settings.timeControl);
  return { ratings, speeds, key: `${ratings.join(',')}|${speeds.join(',')}` };
}

export function toLichessRating(rating: number, system: Settings['ratingSystem']): number {
  switch (system) {
    case 'lichess':
      return rating;
    case 'chesscom':
      return rating + (rating < 1500 ? 200 : rating > 2000 ? 100 : 150);
    case 'fide':
      return rating + 250;
    case 'uscf':
      return rating + 200;
    default: {
      const never: never = system;
      return never;
    }
  }
}

function bucketsAround(rating: number): number[] {
  const index = BUCKETS.findLastIndex((bucket) => bucket <= rating);
  const lower = BUCKETS[Math.max(0, index)] ?? 0;
  const next = BUCKETS[index + 1];
  if (next === undefined) return [BUCKETS[index - 1] ?? 2200, lower];
  return rating - lower < (next - lower) / 2 && index > 0 ? [BUCKETS[index - 1] ?? 0, lower] : [lower, next];
}

function speedsFor(timeControl: Settings['timeControl']): string[] {
  switch (timeControl) {
    case 'bullet':
      return ['bullet', 'blitz'];
    case 'blitz':
      return ['blitz', 'rapid'];
    case 'rapid':
      return ['rapid', 'classical'];
    case 'classical':
      return ['rapid', 'classical'];
    default: {
      const never: never = timeControl;
      return never;
    }
  }
}
