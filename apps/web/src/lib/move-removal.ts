import { plural } from './plural';

/** `Removed Nf3`, or `Removed Nf3 and 2 moves after it` when the moves saved after it went too. */
export function removedMovesMessage(san: string, removed: number): string {
  return removed > 1 ? `Removed ${san} and ${plural(removed - 1, 'move')} after it` : `Removed ${san}`;
}
