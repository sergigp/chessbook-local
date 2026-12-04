import { describe, expect, it } from 'vitest';
import { repertoireSummary } from '../test-support/factories';
import {
  LIST_POLL_MS,
  LIST_POLL_STALL_MS,
  repertoireListPollDelay,
  sortRepertoires,
  treeRepertoire,
} from './repertoire-list';

describe('repertoireListPollDelay', () => {
  it('should not poll when every coverage is known', () => {
    expect(repertoireListPollDelay([repertoireSummary({ coverage: 0.4 })], { changedAt: 0 }, 1000).delay).toBe(false);
  });

  it('should poll while coverage is unknown', () => {
    expect(repertoireListPollDelay([repertoireSummary()], { changedAt: 0 }, 1000).delay).toBe(LIST_POLL_MS);
  });

  it('should stop polling when the list has not changed for the stall window', () => {
    const first = repertoireListPollDelay([repertoireSummary()], { changedAt: 0 }, 1000);

    const stalled = repertoireListPollDelay([repertoireSummary()], first.watch, 1000 + LIST_POLL_STALL_MS);

    expect(stalled.delay).toBe(false);
  });

  it('should keep polling inside the stall window', () => {
    const first = repertoireListPollDelay([repertoireSummary()], { changedAt: 0 }, 1000);

    const later = repertoireListPollDelay([repertoireSummary()], first.watch, 1000 + LIST_POLL_STALL_MS - 1);

    expect(later.delay).toBe(LIST_POLL_MS);
  });

  it('should poll again when the list changes after polling stopped', () => {
    const first = repertoireListPollDelay([repertoireSummary()], { changedAt: 0 }, 1000);
    const stalled = repertoireListPollDelay([repertoireSummary()], first.watch, 1000 + LIST_POLL_STALL_MS);

    const changed = repertoireListPollDelay(
      [repertoireSummary({ savedCount: 1 })],
      stalled.watch,
      2000 + LIST_POLL_STALL_MS,
    );

    expect(changed.delay).toBe(LIST_POLL_MS);
  });
});

describe('treeRepertoire', () => {
  it('should pick the chosen repertoire or the first', () => {
    const repertoires = [{ id: 'w1' }, { id: 'b1' }];

    expect([
      treeRepertoire(repertoires, 'b1'),
      treeRepertoire(repertoires, 'gone'),
      treeRepertoire(repertoires, undefined),
      treeRepertoire([], 'b1'),
    ]).toEqual([{ id: 'b1' }, { id: 'w1' }, { id: 'w1' }, undefined]);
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

    expect(sortRepertoires(repertoires)).toEqual([
      { id: 'w1', side: 'white' },
      { id: 'w2', side: 'white' },
      { id: 'b1', side: 'black' },
      { id: 'b2', side: 'black' },
    ]);
  });
});
