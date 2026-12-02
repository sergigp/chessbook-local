import { act } from '@testing-library/react';
import { vi } from 'vitest';
import { TEST_APP_NOW } from '@chessbook/server/testing/test-app';
import { requestsInFlight } from './in-process-api';

/**
 * Fakes only `setTimeout`/`setInterval`/`Date` (at `TEST_APP_NOW`), so board animations and screen delays run on fake
 * time while the real ones (setImmediate, rAF) let `inProcessApi()` requests finish. Pair with `vi.useRealTimers()`
 * in `afterEach`, and move time with `runFakeTime`.
 *
 * @example
 * beforeEach(() => useFakeTime());
 * await view.user.click(button); await runFakeTime(300);
 */
export function useFakeTime(): void {
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    now: new Date(TEST_APP_NOW),
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  });
}

/** Runs `ms` of fake time in small steps inside `act`, and keeps going until no `inProcessApi()` request is in flight. */
export async function runFakeTime(ms = 3000): Promise<void> {
  const step = 50;
  for (let elapsed = 0; elapsed < ms || requestsInFlight() > 0; elapsed += step) {
    if (elapsed > 60_000) throw new Error('requests never finished');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(step);
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
}
