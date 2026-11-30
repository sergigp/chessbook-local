import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';

/** Empty in-memory database without tables: a request that should be rejected before any query fails loudly. */
export async function openDatabaseUnmigrated(): Promise<Database> {
  return new Kysely<DatabaseSchema>({ dialect: new SqliteDialect({ database: new BetterSqlite3(':memory:') }) });
}
