import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect, sql } from 'kysely';
import { Migrator, type MigrationProvider } from 'kysely/migration';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase, type Database } from './database';
import type { DatabaseSchema } from './database-schema';
import { migrations } from './migrations';

const NOW = '2026-11-30T12:00:00.000Z';
const START_EPD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
const E4_EPD = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -';

type Nullability<T> = null extends T ? 'nullable' : 'not null';
/** Every table and column of `DatabaseSchema` with its nullability: the type makes this list exhaustive. */
type ExpectedSchema = {
  [Table in keyof DatabaseSchema]: {
    [Column in keyof DatabaseSchema[Table]]-?: Nullability<DatabaseSchema[Table][Column]>;
  };
};

const EXPECTED_SCHEMA: ExpectedSchema = {
  settings: { key: 'not null', value_json: 'not null' },
  repertoire: {
    id: 'not null',
    name: 'not null',
    side: 'not null',
    coverage_threshold: 'nullable',
    created_at: 'not null',
  },
  repertoire_move: {
    id: 'not null',
    repertoire_id: 'not null',
    epd: 'not null',
    uci: 'not null',
    san: 'not null',
    epd_after: 'not null',
    mine: 'not null',
    source: 'not null',
    disabled: 'not null',
    created_at: 'not null',
  },
  note: { repertoire_id: 'not null', epd: 'not null', uci: 'not null', text: 'not null' },
  srs_card: {
    move_id: 'not null',
    state: 'not null',
    stability: 'not null',
    difficulty: 'not null',
    due_at: 'not null',
    last_review_at: 'nullable',
    reps: 'not null',
    lapses: 'not null',
    learning_steps: 'not null',
    scheduled_days: 'not null',
  },
  review_log: {
    id: 'not null',
    move_id: 'not null',
    reviewed_at: 'not null',
    outcome: 'not null',
    session_id: 'not null',
  },
  practice_session: { id: 'not null', state_json: 'not null', created_at: 'not null', finished_at: 'nullable' },
  explorer_cache: { source: 'not null', epd: 'not null', band: 'not null', json: 'not null', fetched_at: 'not null' },
  eval_cache: {
    epd: 'not null',
    cp: 'nullable',
    mate: 'nullable',
    depth: 'not null',
    best_uci: 'nullable',
    source: 'not null',
    computed_at: 'not null',
  },
  coverage_cache: { repertoire_id: 'not null', version: 'not null', json: 'not null', computed_at: 'not null' },
  game: {
    id: 'not null',
    source: 'not null',
    url: 'not null',
    played_at: 'not null',
    my_side: 'not null',
    white: 'not null',
    black: 'not null',
    white_rating: 'nullable',
    black_rating: 'nullable',
    result: 'not null',
    time_class: 'not null',
    pgn: 'not null',
    repertoire_id: 'nullable',
    deviation_ply: 'nullable',
    deviation_kind: 'nullable',
    expected_uci: 'nullable',
  },
  daily_activity: { date: 'not null', moves_practiced: 'not null' },
};

const MIGRATION_NAMES = Object.keys(migrations).sort();
/** Every schema version a database on disk can be at before upgrading: empty, then after each migration but the last. */
const OLDER_VERSIONS: readonly (string | undefined)[] = [undefined, ...MIGRATION_NAMES.slice(0, -1)];

describe('database', () => {
  const directories: string[] = [];
  afterEach(() => directories.splice(0).forEach((directory) => rmSync(directory, { recursive: true, force: true })));
  const databasePath = () => {
    const directory = mkdtempSync(join(tmpdir(), 'chessbook-db-'));
    directories.push(directory);
    return join(directory, 'nested', 'chessbook.sqlite');
  };

  it('should create the parent directory and every table of the schema on a new database', async () => {
    const db = await openDatabase(databasePath());

    expect(await schemaOf(db)).toEqual(EXPECTED_SCHEMA);
    expect(await appliedMigrations(db)).toEqual(MIGRATION_NAMES);
    await db.destroy();
  });

  it.each(OLDER_VERSIONS.map((version) => [version ?? 'empty', version] as const))(
    'should upgrade a database at version %s to the latest schema keeping its data',
    async (_, version) => {
      const path = databasePath();
      const old = await openAtVersion(path, version);
      const seeded = await seedExistingTables(old);
      await old.destroy();

      const db = await openDatabase(path);

      expect(await schemaOf(db)).toEqual(EXPECTED_SCHEMA);
      expect(await appliedMigrations(db)).toEqual(MIGRATION_NAMES);
      expect(await rowsOf(db, Object.keys(seeded))).toEqual(seeded);
      await db.destroy();
    },
  );

  it('should keep data and change nothing when migrations run again on reopen', async () => {
    const path = databasePath();
    const first = await openDatabase(path);
    const seeded = await seedExistingTables(first);
    await first.destroy();

    const reopened = await openDatabase(path);
    await reopened.destroy();
    const db = await openDatabase(path);

    expect(await schemaOf(db)).toEqual(EXPECTED_SCHEMA);
    expect(await appliedMigrations(db)).toEqual(MIGRATION_NAMES);
    expect(await rowsOf(db, Object.keys(seeded))).toEqual(seeded);
    await db.destroy();
  });

  it('should refuse to open a database migrated by a newer version of the app', async () => {
    const path = databasePath();
    const db = await openDatabase(path);
    await db
      .insertInto('kysely_migration' as never)
      .values({ name: '9999_from_the_future', timestamp: NOW } as never)
      .execute();
    await db.destroy();

    await expect(openDatabase(path)).rejects.toThrow(/9999_from_the_future/);
  });

  it('should delete what belongs to a repertoire with it and unlink its games', async () => {
    const db = await openDatabase(':memory:');
    await seedExistingTables(db);

    await db.deleteFrom('repertoire').where('id', '=', 'white-1').execute();

    expect(await rowsOf(db, ['repertoire_move', 'note', 'srs_card', 'review_log', 'coverage_cache'])).toEqual({
      repertoire_move: [],
      note: [],
      srs_card: [],
      review_log: [],
      coverage_cache: [],
    });
    expect(await db.selectFrom('game').select(['id', 'repertoire_id']).execute()).toEqual([
      { id: 'game-1', repertoire_id: null },
    ]);
    await db.destroy();
  });
});

/** A database on disk migrated only up to `version` (`undefined`: no migration at all). */
async function openAtVersion(path: string, version: string | undefined): Promise<Database> {
  mkdirSync(dirname(path), { recursive: true });
  const sqlite = new BetterSqlite3(path);
  sqlite.pragma('foreign_keys = ON');
  const db = new Kysely<DatabaseSchema>({ dialect: new SqliteDialect({ database: sqlite }) });
  if (version !== undefined) {
    const provider: MigrationProvider = { getMigrations: async () => migrations };
    const { error } = await new Migrator({ db, provider }).migrateTo(version);
    if (error) throw error;
  }
  return db;
}

/** Inserts one row into every table that exists at this version, related to each other; returns what it inserted. */
async function seedExistingTables(db: Database): Promise<Record<string, unknown[]>> {
  const existing = new Set((await db.introspection.getTables()).map((table) => table.name));
  const rows: Partial<{ [Table in keyof DatabaseSchema]: Record<string, unknown> }> = {
    settings: { key: 'boardTheme', value_json: '"green"' },
    repertoire: { id: 'white-1', name: 'White openings', side: 'white', coverage_threshold: 0.01, created_at: NOW },
    repertoire_move: {
      id: 'move-1',
      repertoire_id: 'white-1',
      epd: START_EPD,
      uci: 'e2e4',
      san: 'e4',
      epd_after: E4_EPD,
      mine: 1,
      source: 'manual',
      disabled: 0,
      created_at: NOW,
    },
    note: { repertoire_id: 'white-1', epd: START_EPD, uci: 'e2e4', text: 'main line' },
    srs_card: {
      move_id: 'move-1',
      state: 2,
      stability: 3.5,
      difficulty: 5.1,
      due_at: NOW,
      last_review_at: NOW,
      reps: 2,
      lapses: 0,
      learning_steps: 0,
      scheduled_days: 3,
    },
    review_log: { id: 1, move_id: 'move-1', reviewed_at: NOW, outcome: 'correct', session_id: 'session-1' },
    practice_session: { id: 'session-1', state_json: '{}', created_at: NOW, finished_at: null },
    explorer_cache: { source: 'lichess', epd: START_EPD, band: 'all', json: '{}', fetched_at: NOW },
    eval_cache: { epd: START_EPD, cp: 20, mate: null, depth: 30, best_uci: 'e2e4', source: 'cloud', computed_at: NOW },
    coverage_cache: { repertoire_id: 'white-1', version: 'v1', json: '{}', computed_at: NOW },
    game: {
      id: 'game-1',
      source: 'lichess',
      url: 'https://lichess.org/abcdefgh',
      played_at: NOW,
      my_side: 'white',
      white: 'me',
      black: 'them',
      white_rating: 1500,
      black_rating: null,
      result: '1-0',
      time_class: 'blitz',
      pgn: '1. e4 *',
      repertoire_id: 'white-1',
      deviation_ply: 3,
      deviation_kind: 'mine',
      expected_uci: 'g1f3',
    },
    daily_activity: { date: '2026-11-30', moves_practiced: 12 },
  };
  const seeded: Record<string, unknown[]> = {};
  for (const [table, row] of Object.entries(rows)) {
    if (!existing.has(table)) continue;
    await db
      .insertInto(table as keyof DatabaseSchema)
      .values(row as never)
      .execute();
    seeded[table] = [row];
  }
  return seeded;
}

async function rowsOf(db: Database, tables: readonly string[]): Promise<Record<string, unknown[]>> {
  const result: Record<string, unknown[]> = {};
  for (const table of tables) {
    result[table] = await db
      .selectFrom(table as keyof DatabaseSchema)
      .selectAll()
      .execute();
  }
  return result;
}

async function appliedMigrations(db: Database): Promise<string[]> {
  const { rows } = await sql<{ name: string }>`select name from kysely_migration order by name`.execute(db);
  return rows.map((row) => row.name);
}

/** The user tables and their columns as SQLite reports them (a non-null primary key counts as `not null`). */
async function schemaOf(db: Database): Promise<Record<string, Record<string, string>>> {
  const tables = (await db.introspection.getTables()).filter((table) => !table.name.startsWith('kysely_'));
  const schema: Record<string, Record<string, string>> = {};
  for (const table of tables) {
    const { rows } = await sql<{ name: string; notnull: number; pk: number }>`
      select name, "notnull", pk from pragma_table_info(${table.name})
    `.execute(db);
    schema[table.name] = Object.fromEntries(
      rows.map((column) => [column.name, column.notnull === 1 || column.pk > 0 ? 'not null' : 'nullable']),
    );
  }
  return schema;
}
