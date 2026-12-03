/** How long a request may wait for Lichess before answering with what is cached (and `pending`). */
export const NETWORK_BUDGET_MS = 2500;

/** How long a request waits for slow work before answering without it. */
export interface TimeBudget {
  /** The work's value, or undefined when the budget runs out first. The work keeps running either way. */
  within<T>(work: Promise<T>): Promise<T | undefined>;
}

/** Real-time budget of `ms` milliseconds. */
export function createTimerBudget(ms: number = NETWORK_BUDGET_MS): TimeBudget {
  return {
    within: async (work) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), ms);
      });
      try {
        return await Promise.race([work, timeout]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
