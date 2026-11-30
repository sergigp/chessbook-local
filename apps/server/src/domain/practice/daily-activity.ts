import { z } from 'zod';

/** Moves practiced on one UTC day (`YYYY-MM-DD`). */
export const DailyActivity = z.object({
  date: z.iso.date(),
  movesPracticed: z.number().int().min(0),
});
export type DailyActivity = z.infer<typeof DailyActivity>;

const DAY_MS = 24 * 60 * 60 * 1000;

export function dayOf(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function recordPractice(activity: DailyActivity | undefined, date: string, moves: number): DailyActivity {
  return { date, movesPracticed: (activity?.movesPracticed ?? 0) + moves };
}

/** Consecutive days with practice ending today, or yesterday when today has none yet. */
export function streak(activities: readonly DailyActivity[], now: Date): number {
  const practiced = new Set(activities.filter((activity) => activity.movesPracticed > 0).map(({ date }) => date));
  const start = practiced.has(dayOf(now)) ? now.getTime() : now.getTime() - DAY_MS;
  const days = Array.from({ length: practiced.size + 1 }, (_, index) => dayOf(new Date(start - index * DAY_MS)));
  const broken = days.findIndex((day) => !practiced.has(day));
  return broken === -1 ? days.length : broken;
}
