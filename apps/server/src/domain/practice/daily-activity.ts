import { z } from 'zod';

/** Moves practiced on one local calendar day of the server (`YYYY-MM-DD`). */
export const DailyActivity = z.object({
  date: z.iso.date(),
  movesPracticed: z.number().int().min(0),
});

export type DailyActivity = z.infer<typeof DailyActivity>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The server's local calendar day of `now` (honours the process `TZ`). */
export function dayOf(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function recordPractice(activity: DailyActivity | undefined, date: string, moves: number): DailyActivity {
  return { date, movesPracticed: (activity?.movesPracticed ?? 0) + moves };
}

/** Consecutive days with practice ending today, or yesterday when today has none yet. */
export function streak(activities: readonly DailyActivity[], now: Date): number {
  const practiced = new Set(activities.filter((activity) => activity.movesPracticed > 0).map(({ date }) => date));
  const today = dayOf(now);
  const start = practiced.has(today) ? today : daysBefore(today, 1);
  const days = Array.from({ length: practiced.size + 1 }, (_, index) => daysBefore(start, index));
  const broken = days.findIndex((day) => !practiced.has(day));
  return broken === -1 ? days.length : broken;
}

/** The calendar day `days` days before `date`, by date arithmetic so DST days of 23h/25h never skip or repeat. */
function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(date) - days * DAY_MS).toISOString().slice(0, 10);
}
