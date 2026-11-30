import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { CoverageCacheEntry } from '../../domain/repertoire/coverage-cache-entry';
import type { RepertoireAnalysis } from '../../domain/repertoire/repertoire-analysis';
import type { Database } from '../shared/database';

export interface CoverageCacheRepository {
  find(repertoireId: RepertoireId): Promise<CoverageCacheEntry | undefined>;
  /** Upsert by repertoire. */
  save(entry: CoverageCacheEntry): Promise<void>;
}

export function createSqliteCoverageCacheRepository(db: Database): CoverageCacheRepository {
  return {
    find: async (repertoireId) => {
      const row = await db
        .selectFrom('coverage_cache')
        .selectAll()
        .where('repertoire_id', '=', repertoireId)
        .executeTakeFirst();
      return (
        row && {
          repertoireId,
          version: row.version,
          analysis: JSON.parse(row.json) as RepertoireAnalysis,
          computedAt: row.computed_at,
        }
      );
    },
    save: async (entry) => {
      const row = {
        repertoire_id: entry.repertoireId,
        version: entry.version,
        json: JSON.stringify(entry.analysis),
        computed_at: entry.computedAt,
      };
      await db
        .insertInto('coverage_cache')
        .values(row)
        .onConflict((c) => c.column('repertoire_id').doUpdateSet(row))
        .execute();
    },
  };
}
