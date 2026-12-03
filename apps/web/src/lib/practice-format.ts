import type { Side } from '@chessbook/domain/chess/side';

/** "Play your first move…" until the user has a move of their own on the board, then "Play the correct move…". */
export function promptText(plies: number, side: Side): string {
  const firstMovePly = side === 'white' ? 0 : 1;
  return plies <= firstMovePly ? 'Play your first move on the board.' : 'Play the correct move on the board.';
}

/** `0.734` → `73%`. */
export function formatPercent(value: number): string {
  return `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`;
}

/**
 * How far away a due date is, for "Your next practice will be due …".
 *
 * @example formatDueIn('2026-12-03T10:00:00Z', new Date('2026-11-30T10:00:00Z')) // 'in 3 days'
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

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
