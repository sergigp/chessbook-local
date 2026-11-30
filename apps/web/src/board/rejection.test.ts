import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REJECTION_MS, runRejection } from './rejection';

describe('runRejection', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('should show the move at once and take it back after 500 ms', () => {
    const events: string[] = [];
    runRejection({ show: () => events.push('show'), revert: () => events.push('revert') });
    vi.advanceTimersByTime(REJECTION_MS - 1);
    const beforeDelay = [...events];
    vi.advanceTimersByTime(1);
    expect({ beforeDelay, after: events, delay: REJECTION_MS }).toEqual({
      beforeDelay: ['show'],
      after: ['show', 'revert'],
      delay: 500,
    });
  });

  it('should skip the revert if cancelled', () => {
    const events: string[] = [];
    const cancel = runRejection({ show: () => events.push('show'), revert: () => events.push('revert') });
    cancel();
    vi.advanceTimersByTime(REJECTION_MS * 2);
    expect(events).toEqual(['show']);
  });
});
