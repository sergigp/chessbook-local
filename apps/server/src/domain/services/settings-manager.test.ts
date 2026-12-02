import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { createSettingsManager } from './settings-manager';

describe('settings manager username seeding', () => {
  it('should seed missing usernames before onboarding', async () => {
    const repository = createSqliteSettingsRepository(await testDatabase());
    const settings = createSettingsManager(repository);

    const result = await settings.seedUsernames({ chesscomUsername: 'hero', lichessUsername: '  alice  ' });

    expect(result).toEqual({ ignored: [] });
    expect(await repository.get()).toEqual({ ...DEFAULT_SETTINGS, chesscomUsername: 'hero', lichessUsername: 'alice' });
  });

  it('should ignore an invalid username and keep settings readable', async () => {
    const repository = createSqliteSettingsRepository(await testDatabase());
    const settings = createSettingsManager(repository);

    const result = await settings.seedUsernames({ chesscomUsername: 'hero', lichessUsername: 'my name' });

    expect(result).toEqual({ ignored: ['lichessUsername'] });
    expect(await settings.get()).toEqual({ ...DEFAULT_SETTINGS, chesscomUsername: 'hero' });
    expect(await settings.seedUsernames({ lichessUsername: 'my name' })).toEqual({ ignored: ['lichessUsername'] });
  });

  it('should keep stored usernames', async () => {
    const repository = createSqliteSettingsRepository(await testDatabase());
    await repository.save({ ...DEFAULT_SETTINGS, lichessUsername: 'bob' });

    await createSettingsManager(repository).seedUsernames({ lichessUsername: 'alice' });

    expect(await repository.get()).toEqual({ ...DEFAULT_SETTINGS, lichessUsername: 'bob' });
  });

  it('should not seed after onboarding', async () => {
    const repository = createSqliteSettingsRepository(await testDatabase());
    await repository.save({ ...DEFAULT_SETTINGS, onboarded: true });

    await createSettingsManager(repository).seedUsernames({ lichessUsername: 'alice' });

    expect(await repository.get()).toEqual({ ...DEFAULT_SETTINGS, onboarded: true });
  });
});
