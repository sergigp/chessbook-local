import { describe, expect, it } from 'vitest';
import { virtualTime } from '../testing/fake-http-server';
import { createRateLimiter } from './rate-limiter';

const SPACING_MS = 300;

describe('rate limiter', () => {
  it('should run the first task without waiting', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);

    const result = await limiter.schedule(async () => 'done');

    expect({ result, sleeps: time.sleeps }).toEqual({ result: 'done', sleeps: [] });
  });

  it('should space a burst of tasks and keep their order', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);
    const origin = time.now();
    const startedAt: number[] = [];

    const results = await Promise.all(
      ['a', 'b', 'c'].map((name) =>
        limiter.schedule(async () => {
          startedAt.push(time.now() - origin);
          return name;
        }),
      ),
    );

    expect({ results, startedAt, sleeps: time.sleeps }).toEqual({
      results: ['a', 'b', 'c'],
      startedAt: [0, 300, 600],
      sleeps: [300, 300],
    });
  });

  it('should not wait when the spacing already elapsed', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);
    await limiter.schedule(async () => undefined);
    time.advance(SPACING_MS + 1);

    await limiter.schedule(async () => undefined);

    expect(time.sleeps).toEqual([]);
  });

  it('should only wait for what is left of the spacing', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);
    await limiter.schedule(async () => undefined);
    time.advance(100);

    await limiter.schedule(async () => undefined);

    expect(time.sleeps).toEqual([200]);
  });

  it('should run one task at a time', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(0, time.sleep, time.now);
    const events: string[] = [];
    const first = deferred();

    const runs = [
      limiter.schedule(async () => {
        events.push('first started');
        await first.promise;
        events.push('first finished');
      }),
      limiter.schedule(async () => {
        events.push('second started');
      }),
    ];
    await flush();
    events.push('first released');
    first.resolve();
    await Promise.all(runs);

    expect(events).toEqual(['first started', 'first released', 'first finished', 'second started']);
  });

  it('should keep the queue running after a task fails', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);

    const failed = limiter.schedule(async () => {
      throw new Error('upstream down');
    });
    const next = limiter.schedule(async () => 'next');

    await expect(failed).rejects.toThrow('upstream down');
    expect({ next: await next, pending: limiter.pending() }).toEqual({ next: 'next', pending: 0 });
  });

  it('should delay the queue while paused', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);
    await limiter.schedule(async () => undefined);
    const pausedAt = time.now();
    limiter.pause(60_000);

    await limiter.schedule(async () => undefined);

    expect({ sleeps: time.sleeps, waited: time.now() - pausedAt }).toEqual({ sleeps: [60_000], waited: 60_000 });
  });

  it('should keep the longest pause', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);
    limiter.pause(5_000);
    limiter.pause(1_000);

    await limiter.schedule(async () => undefined);

    expect(time.sleeps).toEqual([5_000]);
  });

  it('should count the tasks not yet finished', async () => {
    const time = virtualTime();
    const limiter = createRateLimiter(SPACING_MS, time.sleep, time.now);
    const gate = deferred();

    const runs = [limiter.schedule(() => gate.promise), limiter.schedule(async () => undefined)];
    const pendingWhileBlocked = limiter.pending();
    gate.resolve();
    await Promise.all(runs);

    expect({ pendingWhileBlocked, pendingAfter: limiter.pending() }).toEqual({
      pendingWhileBlocked: 2,
      pendingAfter: 0,
    });
  });
});

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function flush() {
  for (let index = 0; index < 10; index++) await Promise.resolve();
}
