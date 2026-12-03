import { describe, expect, it } from 'vitest';
import type { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { LIST_POLL_MS, LIST_POLL_STALL_MS, repertoireListPollDelay, sortRepertoires } from './repertoire-list';

const summary = (overrides: Partial<RepertoireSummary> = {}): RepertoireSummary => ({
  id: 'white-1' as RepertoireId,
  name: 'White openings',
  side: 'white',
  mastery: 0,
  savedCount: 0,
  dueCount: 0,
  ...overrides,
});

describe('repertoireListPollDelay', () => {
  it('should not poll when every coverage is known', () => {
    expect(repertoireListPollDelay([summary({ coverage: 0.4 })], { changedAt: 0 }, 1000).delay).toBe(false);
  });

  it('should poll while coverage is unknown', () => {
    expect(repertoireListPollDelay([summary()], { changedAt: 0 }, 1000).delay).toBe(LIST_POLL_MS);
  });

  it('should stop polling when the list has not changed for the stall window', () => {
    const first = repertoireListPollDelay([summary()], { changedAt: 0 }, 1000);

    const stalled = repertoireListPollDelay([summary()], first.watch, 1000 + LIST_POLL_STALL_MS);

    expect(stalled.delay).toBe(false);
  });

  it('should keep polling inside the stall window', () => {
    const first = repertoireListPollDelay([summary()], { changedAt: 0 }, 1000);

    const later = repertoireListPollDelay([summary()], first.watch, 1000 + LIST_POLL_STALL_MS - 1);

    expect(later.delay).toBe(LIST_POLL_MS);
  });

  it('should poll again when the list changes after polling stopped', () => {
    const first = repertoireListPollDelay([summary()], { changedAt: 0 }, 1000);
    const stalled = repertoireListPollDelay([summary()], first.watch, 1000 + LIST_POLL_STALL_MS);

    const changed = repertoireListPollDelay([summary({ savedCount: 1 })], stalled.watch, 2000 + LIST_POLL_STALL_MS);

    expect(changed.delay).toBe(LIST_POLL_MS);
  });
});

describe('sortRepertoires', () => {
  it('should put White repertoires first and keep the server order in each side', () => {
    const repertoires = [
      { id: 'b1', side: 'black' },
      { id: 'w1', side: 'white' },
      { id: 'b2', side: 'black' },
      { id: 'w2', side: 'white' },
    ] as const;

    expect(sortRepertoires(repertoires).map((item) => item.id)).toEqual(['w1', 'w2', 'b1', 'b2']);
  });
});
