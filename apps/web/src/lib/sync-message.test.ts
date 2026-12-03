import { describe, expect, it } from 'vitest';
import type { SyncReport } from '@chessbook/domain/games/sync-report';
import { syncMessage } from './sync-message';

const report = (overrides: Partial<SyncReport> = {}): SyncReport => ({
  fetched: 0,
  added: 0,
  mistakes: 0,
  gaps: 0,
  errors: [],
  ...overrides,
});

describe('syncMessage', () => {
  it('should count new games with their mistakes and gaps', () => {
    expect(syncMessage(report({ fetched: 2, added: 2, mistakes: 1 }))).toEqual('2 new games: 1 mistake, 0 gaps');
  });

  it('should report mistakes and gaps found by the re-review when no game was added', () => {
    expect(syncMessage(report({ mistakes: 2, gaps: 1 }))).toEqual('No new games: 2 mistakes, 1 gap');
  });

  it('should say only no new games when nothing changed', () => {
    expect(syncMessage(report())).toEqual('No new games');
  });

  it('should append source errors', () => {
    expect(syncMessage(report({ errors: ['Lichess failed'] }))).toEqual('No new games. Lichess failed');
  });
});
