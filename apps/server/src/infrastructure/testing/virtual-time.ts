import type { Clock } from '../shared/clock';

/** Rate limiter clock that only moves when the limiter sleeps (or on `advance`); records the sleeps. */
export function virtualTime(): {
  now(): number;
  clock: Clock;
  sleep(ms: number): Promise<void>;
  advance(ms: number): void;
  sleeps: number[];
} {
  let current = 1_000_000;
  const sleeps: number[] = [];
  return {
    sleeps,
    now: () => current,
    clock: { now: () => new Date(current) },
    advance: (ms) => {
      current += ms;
    },
    sleep: async (ms) => {
      sleeps.push(ms);
      current += ms;
    },
  };
}
