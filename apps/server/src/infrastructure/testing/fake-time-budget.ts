import type { TimeBudget } from '../shared/time-budget';

/**
 * Budget that waits only for work that settles without real time passing (in-memory fakes); anything still pending
 * after the current macrotask is over budget. Deterministic: no timers race the test.
 */
export function settledOnlyBudget(): TimeBudget {
  return {
    within: (work) => Promise.race([work, new Promise<undefined>((resolve) => setImmediate(() => resolve(undefined)))]),
  };
}
