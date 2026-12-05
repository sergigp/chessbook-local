import { describe, expect, it } from 'vitest';
import { Username } from '@chessbook/domain/settings/username';
import { DEFAULT_SETTINGS } from '@chessbook/domain/settings/settings';
import { createSettingsManager } from '../../domain/services/settings-manager';
import { createSqliteSettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { openDatabaseUnmigrated } from '../../infrastructure/testing/unmigrated-database';
import { settingsRouter } from './settings';

describe('settings routes', () => {
  it('should return defaults', async () => {
    const db = await testDatabase();
    const app = settingsRouter(
      createSettingsManager({ settings: createSqliteSettingsRepository(db), transactor: createSqliteTransactor(db) }),
    );

    const response = await app.request('/');

    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: DEFAULT_SETTINGS });
  });

  it('should update settings', async () => {
    const db = await testDatabase();
    const repository = createSqliteSettingsRepository(db);
    const app = settingsRouter(createSettingsManager({ settings: repository, transactor: createSqliteTransactor(db) }));

    const response = await app.request(
      '/',
      jsonPatch({ rating: 1190, ratingSystem: 'chesscom', chesscomUsername: 'hero' }),
    );

    const expected = { ...DEFAULT_SETTINGS, rating: 1190, ratingSystem: 'chesscom', chesscomUsername: 'hero' };
    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: expected });
    expect(await repository.get()).toEqual(expected);
  });

  it('should clear a username', async () => {
    const db = await testDatabase();
    const repository = createSqliteSettingsRepository(db);
    await repository.save({ ...DEFAULT_SETTINGS, chesscomUsername: Username.parse('hero') });
    const app = settingsRouter(createSettingsManager({ settings: repository, transactor: createSqliteTransactor(db) }));

    const response = await app.request('/', jsonPatch({ chesscomUsername: null }));

    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: DEFAULT_SETTINGS });
    expect(await repository.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('should keep every field of concurrent updates', async () => {
    const db = await testDatabase();
    const repository = createSqliteSettingsRepository(db);
    const app = settingsRouter(createSettingsManager({ settings: repository, transactor: createSqliteTransactor(db) }));

    await Promise.all([
      app.request('/', jsonPatch({ sound: false })),
      app.request('/', jsonPatch({ animation: 'slow' })),
    ]);

    expect(await repository.get()).toEqual({ ...DEFAULT_SETTINGS, sound: false, animation: 'slow' });
  });

  it('should update the theme', async () => {
    const db = await testDatabase();
    const repository = createSqliteSettingsRepository(db);
    const app = settingsRouter(createSettingsManager({ settings: repository, transactor: createSqliteTransactor(db) }));

    const response = await app.request('/', jsonPatch({ theme: 'light' }));

    const expected = { ...DEFAULT_SETTINGS, theme: 'light' };
    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: expected });
    expect(await repository.get()).toEqual(expected);
  });

  it('should fail to update with an unknown theme', async () => {
    const db = await openDatabaseUnmigrated();
    const app = settingsRouter(
      createSettingsManager({ settings: createSqliteSettingsRepository(db), transactor: createSqliteTransactor(db) }),
    );

    const response = await app.request('/', jsonPatch({ theme: 'sepia' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid option: expected one of "dark"|"light"' },
    });
  });

  it('should update the winning threshold', async () => {
    const db = await testDatabase();
    const repository = createSqliteSettingsRepository(db);
    const app = settingsRouter(createSettingsManager({ settings: repository, transactor: createSqliteTransactor(db) }));

    const response = await app.request('/', jsonPatch({ winningThreshold: 2.5 }));

    const expected = { ...DEFAULT_SETTINGS, winningThreshold: 2.5 };
    expect({ status: response.status, body: await response.json() }).toEqual({ status: 200, body: expected });
    expect(await repository.get()).toEqual(expected);
  });

  it('should fail to update with a winning threshold outside the choices', async () => {
    const db = await openDatabaseUnmigrated();
    const app = settingsRouter(
      createSettingsManager({ settings: createSqliteSettingsRepository(db), transactor: createSqliteTransactor(db) }),
    );

    const response = await app.request('/', jsonPatch({ winningThreshold: 1.2 }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Invalid option: expected one of 1|1.5|2|2.5|3' },
    });
  });

  it('should fail to update with an invalid rating', async () => {
    const db = await testDatabase();
    const app = settingsRouter(
      createSettingsManager({ settings: createSqliteSettingsRepository(db), transactor: createSqliteTransactor(db) }),
    );

    const response = await app.request('/', jsonPatch({ rating: 9000 }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: 'Invalid request: Too big: expected number to be <=3200' },
    });
  });
});

function jsonPatch(body: unknown): RequestInit {
  return { method: 'PATCH', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } };
}
