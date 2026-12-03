import { systemClock, type Clock } from './clock';

export interface RateLimiter {
  /** Runs tasks one at a time with a minimum spacing; `pause` delays the queue (e.g. after HTTP 429). */
  schedule<T>(task: () => Promise<T>): Promise<T>;
  pause(ms: number): void;
  pending(): number;
}

/** How the limiter tells and waits for time; real time by default, virtual in tests. */
export interface RateLimiterTiming {
  readonly clock: Clock;
  sleep(ms: number): Promise<void>;
}

export function createRateLimiter(
  minSpacingMs: number,
  timing: RateLimiterTiming = { clock: systemClock, sleep: defaultSleep },
): RateLimiter {
  const now = () => timing.clock.now().getTime();
  const { sleep } = timing;
  let chain: Promise<unknown> = Promise.resolve();
  let lastRun = Number.NEGATIVE_INFINITY;
  let pausedUntil = 0;
  let queued = 0;
  return {
    schedule: (task) => {
      queued++;
      const run = chain.then(async () => {
        const wait = Math.max(lastRun + minSpacingMs, pausedUntil) - now();
        if (wait > 0) await sleep(wait);
        lastRun = now();
        try {
          return await task();
        } finally {
          queued--;
        }
      });
      chain = run.catch(() => undefined);
      return run;
    },
    pause: (ms) => {
      pausedUntil = Math.max(pausedUntil, now() + ms);
    },
    pending: () => queued,
  };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
