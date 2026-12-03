import { plural } from './plural';

/**
 * How far away a due date is: `now`, `in 20 minutes`, `in 3 days`; undefined without a (valid) due date.
 *
 * @example `Next review due ${formatDueIn('2026-12-03T10:00:00Z', new Date('2026-11-30T10:00:00Z'))}` // 'in 3 days'
 */
export function formatDueIn(dueAt: string | undefined, now: Date): string | undefined {
  if (!dueAt) return undefined;
  const ms = new Date(dueAt).getTime() - now.getTime();
  if (!Number.isFinite(ms)) return undefined;
  if (ms <= 60_000) return 'now';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `in ${plural(minutes, 'minute')}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${plural(hours, 'hour')}`;
  return `in ${plural(Math.round(hours / 24), 'day')}`;
}
