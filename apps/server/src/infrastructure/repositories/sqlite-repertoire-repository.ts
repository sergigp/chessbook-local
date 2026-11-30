import { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';

export interface RepertoireRepository {
  list(): Promise<Repertoire[]>;
  findById(id: RepertoireId): Promise<Repertoire | undefined>;
  insert(repertoire: Repertoire): Promise<void>;
  save(repertoire: Repertoire): Promise<void>;
  delete(id: RepertoireId): Promise<void>;
}

export function createSqliteRepertoireRepository(db: Database): RepertoireRepository {
  return {
    list: async () => {
      const rows = await db.selectFrom('repertoire').selectAll().orderBy('created_at').orderBy('id').execute();
      return rows.map(toRepertoire);
    },
    findById: async (id) => {
      const row = await db.selectFrom('repertoire').selectAll().where('id', '=', id).executeTakeFirst();
      return row && toRepertoire(row);
    },
    insert: async (repertoire) => {
      await db.insertInto('repertoire').values(toRow(repertoire)).execute();
    },
    save: async (repertoire) => {
      await db.updateTable('repertoire').set(toRow(repertoire)).where('id', '=', repertoire.id).execute();
    },
    delete: async (id) => {
      await db.deleteFrom('repertoire').where('id', '=', id).execute();
    },
  };
}

function toRepertoire(row: DatabaseSchema['repertoire']): Repertoire {
  return Repertoire.parse({
    id: row.id,
    name: row.name,
    side: row.side,
    coverageThreshold: row.coverage_threshold ?? undefined,
    createdAt: row.created_at,
  });
}

function toRow(repertoire: Repertoire): DatabaseSchema['repertoire'] {
  return {
    id: repertoire.id,
    name: repertoire.name,
    side: repertoire.side,
    coverage_threshold: repertoire.coverageThreshold ?? null,
    created_at: repertoire.createdAt,
  };
}
