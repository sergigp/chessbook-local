import type { TimeControl } from '@chessbook/domain/settings/time-control';

export const RATING_MIN = 400;
export const RATING_MAX = 3200;

/** The detected time control to use first (the chips let the user pick another): rapid, blitz, classical, bullet. */
export function preferredTimeControl(ratings: Partial<Record<TimeControl, number>>): TimeControl | undefined {
  const order: readonly TimeControl[] = ['rapid', 'blitz', 'classical', 'bullet'];
  return order.find((control) => ratings[control] !== undefined);
}

/** A whole rating inside the slider's range. */
export function clampRating(rating: number): number {
  return Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(rating)));
}
