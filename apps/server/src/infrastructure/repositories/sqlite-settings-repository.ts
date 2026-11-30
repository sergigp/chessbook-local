import { DEFAULT_SETTINGS, Settings } from '@chessbook/domain/settings/settings';
import type { Database } from '../shared/database';

export interface SettingsRepository {
  /** Stored settings merged over defaults. */
  get(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
}

export function createSqliteSettingsRepository(db: Database): SettingsRepository {
  return {
    get: async () => {
      const rows = await db.selectFrom('settings').selectAll().execute();
      const stored = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value_json) as unknown]));
      return Settings.parse({ ...DEFAULT_SETTINGS, ...stored });
    },
    save: async (settings) => {
      const rows = Object.entries(settings)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => ({ key, value_json: JSON.stringify(value) }));
      await db.transaction().execute(async (trx) => {
        await trx.deleteFrom('settings').execute();
        if (rows.length > 0) await trx.insertInto('settings').values(rows).execute();
      });
    },
  };
}
