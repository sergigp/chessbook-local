import { describe, expect, it } from 'vitest';
import { syncFailureNotice } from './sync-failure';

describe('syncFailureNotice', () => {
  it('should ask for a username and offer the settings if none is set', () => {
    expect(syncFailureNotice({ status: 422, message: 'No username' })).toEqual({
      message: 'Add a Lichess or Chess.com username to sync your games.',
      offerSettings: true,
    });
  });

  it('should show the error otherwise', () => {
    expect([
      syncFailureNotice({ status: 502, message: 'Lichess is down' }),
      syncFailureNotice({ message: 'Failed to fetch' }),
    ]).toEqual([
      { message: 'Lichess is down', offerSettings: false },
      { message: 'Failed to fetch', offerSettings: false },
    ]);
  });
});
