import type { Epd } from '@chessbook/domain/chess/epd';
import { Evaluation } from '@chessbook/domain/explorer/evaluation';
import type { Clock } from '../shared/clock';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';

/** Stored engine evaluations by position (`eval_cache`). */
export interface EvaluationRepository {
  find(epd: Epd): Promise<Evaluation | undefined>;
  /** Stores the evaluation, replacing the one stored for the position. */
  save(epd: Epd, evaluation: Evaluation): Promise<void>;
}

export function createSqliteEvaluationRepository(db: Database, clock: Clock): EvaluationRepository {
  return {
    find: async (epd) => {
      const row = await db.selectFrom('eval_cache').selectAll().where('epd', '=', epd).executeTakeFirst();
      return row && toEvaluation(row);
    },
    save: async (epd, evaluation) => {
      const row = toRow(epd, evaluation, clock.now());
      await db
        .insertInto('eval_cache')
        .values(row)
        .onConflict((c) => c.column('epd').doUpdateSet(row))
        .execute();
    },
  };
}

function toEvaluation(row: DatabaseSchema['eval_cache']): Evaluation {
  return Evaluation.parse({
    cp: row.cp ?? undefined,
    mate: row.mate ?? undefined,
    depth: row.depth,
    bestUci: row.best_uci ?? undefined,
    source: row.source,
  });
}

function toRow(epd: Epd, evaluation: Evaluation, now: Date): DatabaseSchema['eval_cache'] {
  return {
    epd,
    cp: evaluation.cp ?? null,
    mate: evaluation.mate ?? null,
    depth: evaluation.depth,
    best_uci: evaluation.bestUci ?? null,
    source: evaluation.source,
    computed_at: now.toISOString(),
  };
}
