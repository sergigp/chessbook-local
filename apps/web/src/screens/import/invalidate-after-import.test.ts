import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '../../app/query-keys';
import { invalidateAfterImport } from './invalidate-after-import';

describe('invalidateAfterImport', () => {
  it('should mark the imported repertoire queries stale and keep other repertoires fresh', async () => {
    const client = new QueryClient();
    const keys = [
      queryKeys.repertoireOverview('rep-1'),
      queryKeys.repertoireTree('rep-1'),
      queryKeys.repertoireGaps('rep-1', 10),
      queryKeys.positionReport('rep-1', 'e2e4'),
      queryKeys.repertoires(),
      queryKeys.practiceOverview(),
      queryKeys.gamesReview(),
      queryKeys.repertoireOverview('rep-2'),
    ];
    for (const key of keys) client.setQueryData(key, {});

    await invalidateAfterImport(client, 'rep-1');

    expect(keys.map((key) => [key, client.getQueryState(key)?.isInvalidated])).toEqual(
      keys.map((key) => [key, key[1] !== 'rep-2']),
    );
  });
});
