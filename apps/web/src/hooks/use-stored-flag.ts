import { useState } from 'react';
import { z } from 'zod';

/** How a flag is stored: '1' on, '0' off. */
const StoredFlag = z.enum(['0', '1']).transform((stored) => stored === '1');

/**
 * A boolean UI preference remembered in localStorage (falls back to `initial` when storage is unavailable).
 *
 * @example const [showStats, setShowStats] = useStoredFlag('builder.showStats', true);
 */
export function useStoredFlag(key: string, initial: boolean): [boolean, (value: boolean) => void] {
  const storageKey = `chessbook.${key}`;
  const [value, setValue] = useState(() => readFlag(storageKey) ?? initial);
  const set = (next: boolean) => {
    setValue(next);
    try {
      localStorage.setItem(storageKey, next ? '1' : '0');
    } catch {
      // storage blocked: keep the in-memory value
    }
  };
  return [value, set];
}

function readFlag(key: string): boolean | undefined {
  try {
    return StoredFlag.safeParse(localStorage.getItem(key)).data;
  } catch {
    return undefined;
  }
}
