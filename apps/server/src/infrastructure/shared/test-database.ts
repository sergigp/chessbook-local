import { openDatabase, type Database } from './database';

/** Fresh, migrated in-memory database per test. */
export function testDatabase(): Promise<Database> {
  return openDatabase(':memory:');
}
