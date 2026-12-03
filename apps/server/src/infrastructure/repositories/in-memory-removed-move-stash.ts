import type { RemovedMove } from '../../domain/repertoire/removed-move';
import type { Clock } from '../shared/clock';

/** How long a removed move can be restored. */
export const REMOVED_MOVE_TTL_MS = 10 * 60 * 1000;
/** Removed moves kept at most (oldest dropped first). */
export const REMOVED_MOVE_CAPACITY = 50;

/** Short-lived snapshots of removed moves, addressed by an opaque undo token. Lost on restart. */
export interface RemovedMoveStash {
  /** Stores the snapshot under its undo token. */
  put(token: string, removed: RemovedMove): void;
  /** Returns and forgets the snapshot of an unexpired token. */
  take(token: string): RemovedMove | undefined;
}

export function createInMemoryRemovedMoveStash(deps: { readonly clock: Clock }): RemovedMoveStash {
  const entries = new Map<string, { readonly removed: RemovedMove; readonly expiresAt: number }>();
  return {
    put: (token, removed) => {
      entries.set(token, { removed, expiresAt: deps.clock.now().getTime() + REMOVED_MOVE_TTL_MS });
      [...entries.keys()].slice(0, -REMOVED_MOVE_CAPACITY).forEach((oldest) => entries.delete(oldest));
    },
    take: (token) => {
      const entry = entries.get(token);
      entries.delete(token);
      return entry && entry.expiresAt > deps.clock.now().getTime() ? entry.removed : undefined;
    },
  };
}
