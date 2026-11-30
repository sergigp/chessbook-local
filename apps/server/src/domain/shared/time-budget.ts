/** How long a request may wait for Lichess before answering with what is cached (and `pending`). */
export const NETWORK_BUDGET_MS = 2500;

/** The promise's value, or undefined when it takes longer than `ms`. The promise keeps running either way. */
export async function withinBudget<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
