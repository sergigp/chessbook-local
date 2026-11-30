export interface RateLimiter {
  /** Runs tasks one at a time with a minimum spacing; `pause` delays the queue (e.g. after HTTP 429). */
  schedule<T>(task: () => Promise<T>): Promise<T>;
  pause(ms: number): void;
  pending(): number;
}

export function createRateLimiter(minSpacingMs: number, sleep = defaultSleep): RateLimiter {
  let chain: Promise<unknown> = Promise.resolve();
  let lastRun = 0;
  let pausedUntil = 0;
  let queued = 0;
  return {
    schedule: (task) => {
      queued++;
      const run = chain.then(async () => {
        const wait = Math.max(lastRun + minSpacingMs, pausedUntil) - Date.now();
        if (wait > 0) await sleep(wait);
        lastRun = Date.now();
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
      pausedUntil = Math.max(pausedUntil, Date.now() + ms);
    },
    pending: () => queued,
  };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
