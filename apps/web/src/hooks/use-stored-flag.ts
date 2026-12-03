import { useState } from 'react';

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
    const stored = localStorage.getItem(key);
    return stored === null ? undefined : stored === '1';
  } catch {
    return undefined;
  }
}
