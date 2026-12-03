import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimerBudget } from './time-budget';

describe('createTimerBudget', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should give the value of work that finishes within the budget', async () => {
    const budget = createTimerBudget(100);

    const answer = budget.within(delayed('done', 99));
    await vi.advanceTimersByTimeAsync(99);

    expect(await answer).toBe('done');
  });

  it('should answer undefined when the work outlasts the budget', async () => {
    const budget = createTimerBudget(100);

    const answer = budget.within(delayed('done', 101));
    await vi.advanceTimersByTimeAsync(100);

    expect(await answer).toBeUndefined();
  });

  it('should clear its timer once the work finishes', async () => {
    const budget = createTimerBudget(100);

    await budget.within(Promise.resolve('done'));

    expect(vi.getTimerCount()).toBe(0);
  });
});

function delayed<T>(value: T, ms: number): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}
