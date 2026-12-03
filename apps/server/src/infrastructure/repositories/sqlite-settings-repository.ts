import type { Settings } from '@chessbook/domain/settings/settings';
import { StoredSettings } from '../../domain/settings/stored-settings';
import type { Database } from '../shared/database';

/** Settings stored as one row per field; `save` replaces every row atomically. */
export interface SettingsRepository {
  /** The stored fields; empty before the first save. */
  get(): Promise<StoredSettings>;
  save(settings: Settings): Promise<void>;
}

export function createSqliteSettingsRepository(db: Database): SettingsRepository {
  return {
    get: async () => {
      const rows = await db.selectFrom('settings').selectAll().execute();
      return StoredSettings.parse(Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value_json)])));
    },
    save: async (settings) => {
      const rows = Object.entries(settings)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => ({ key, value_json: JSON.stringify(value) }));
      const replace = async (trx: Database) => {
        await trx.deleteFrom('settings').execute();
        if (rows.length > 0) await trx.insertInto('settings').values(rows).execute();
      };
      // Inside a Transactor scope the outer transaction already makes this atomic.
      await (db.isTransaction ? replace(db) : db.transaction().execute(replace));
    },
  };
}
