import type { RateLimiter } from './rate-limiter';

export type Fetch = typeof globalThis.fetch;

const TOO_MANY_REQUESTS = 429;
export const RATE_LIMIT_PAUSE_MS = 60_000;
const MAX_RATE_LIMITED_RETRIES = 3;
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * GET through the rate limiter. On HTTP 429 the limiter is paused for a minute and the request retried (a few times),
 * so every caller sharing the limiter backs off together.
 */
export async function rateLimitedGet(
  limiter: RateLimiter,
  fetch: Fetch,
  url: string,
  headers: Record<string, string>,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await limiter.schedule(() =>
      fetch(url, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }),
    );
    if (response.status !== TOO_MANY_REQUESTS || attempt >= MAX_RATE_LIMITED_RETRIES) return response;
    await response.body?.cancel();
    limiter.pause(RATE_LIMIT_PAUSE_MS);
  }
}

/** Authorization header for Lichess, empty without a token. */
export function bearer(token: string | undefined): Record<string, string> {
  return token ? { authorization: `Bearer ${token}` } : {};
}
