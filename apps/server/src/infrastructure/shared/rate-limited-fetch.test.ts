import { describe, expect, it } from 'vitest';
import { bearer, RATE_LIMIT_PAUSE_MS, rateLimitedGet, type Fetch } from './rate-limited-fetch';
import { virtualTime } from '../testing/fake-http-server';
import { createRateLimiter } from './rate-limiter';

const URL = 'https://lichess.test/api/x';
const SPACING_MS = 300;

describe('rate limited get', () => {
  it('should return the response with the given headers', async () => {
    const time = virtualTime();
    const fetch = scriptedFetch([200]);

    const response = await rateLimitedGet(limiterOn(time), fetch, URL, { accept: 'application/json' });

    expect({ status: response.status, body: await response.text(), calls: fetch.calls }).toEqual({
      status: 200,
      body: 'response 1',
      calls: [{ url: URL, headers: { accept: 'application/json' }, hasSignal: true }],
    });
  });

  it('should back off for a minute and retry after a 429', async () => {
    const time = virtualTime();
    const fetch = scriptedFetch([429, 200]);

    const response = await rateLimitedGet(limiterOn(time), fetch, URL, {});

    expect({ status: response.status, attempts: fetch.calls.length, sleeps: time.sleeps }).toEqual({
      status: 200,
      attempts: 2,
      sleeps: [RATE_LIMIT_PAUSE_MS],
    });
  });

  it('should give up and return the 429 after three retries', async () => {
    const time = virtualTime();
    const fetch = scriptedFetch([429, 429, 429, 429, 200]);

    const response = await rateLimitedGet(limiterOn(time), fetch, URL, {});

    expect({ status: response.status, attempts: fetch.calls.length }).toEqual({ status: 429, attempts: 4 });
  });

  it('should make other callers sharing the limiter wait out the back-off', async () => {
    const time = virtualTime();
    const limiter = limiterOn(time);
    await rateLimitedGet(limiter, scriptedFetch([429, 200]), URL, {});
    const startedAt = time.now();

    await rateLimitedGet(limiter, scriptedFetch([200]), URL, {});

    expect(time.sleeps).toEqual([RATE_LIMIT_PAUSE_MS, SPACING_MS]);
    expect(time.now()).toEqual(startedAt + SPACING_MS);
  });

  it('should return other errors without retrying', async () => {
    const time = virtualTime();
    const fetch = scriptedFetch([503, 200]);

    const response = await rateLimitedGet(limiterOn(time), fetch, URL, {});

    expect({ status: response.status, attempts: fetch.calls.length }).toEqual({ status: 503, attempts: 1 });
  });

  it('should propagate network failures', async () => {
    const time = virtualTime();
    const failing: Fetch = async () => {
      throw new TypeError('fetch failed');
    };

    await expect(rateLimitedGet(limiterOn(time), failing, URL, {})).rejects.toThrow('fetch failed');
  });
});

describe('bearer', () => {
  it('should build the authorization header from a token', () => {
    expect(bearer('secret')).toEqual({ authorization: 'Bearer secret' });
  });

  it('should send no header without a token', () => {
    expect({ undefined: bearer(undefined), empty: bearer('') }).toEqual({ undefined: {}, empty: {} });
  });
});

function limiterOn(time: ReturnType<typeof virtualTime>) {
  return createRateLimiter(SPACING_MS, time.sleep, time.now);
}

/** Answers each call with the next status in `statuses`, recording what was requested. */
function scriptedFetch(statuses: readonly number[]) {
  const calls: { url: string; headers: unknown; hasSignal: boolean }[] = [];
  const fetch: Fetch = async (input, init) => {
    calls.push({ url: String(input), headers: init?.headers, hasSignal: init?.signal instanceof AbortSignal });
    const status = statuses[calls.length - 1] ?? 500;
    return new Response(`response ${calls.length}`, { status });
  };
  return Object.assign(fetch, { calls });
}
