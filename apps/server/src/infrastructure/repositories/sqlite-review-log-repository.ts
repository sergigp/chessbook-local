import { ReviewLog } from '../../domain/practice/review-log';
import type { Database } from '../shared/database';

export interface ReviewLogRepository {
  /** Every log in insertion order. */
  list(): Promise<ReviewLog[]>;
  insert(log: ReviewLog): Promise<void>;
  deleteAll(): Promise<void>;
}

export function createSqliteReviewLogRepository(db: Database): ReviewLogRepository {
  return {
    list: async () => {
      const rows = await db.selectFrom('review_log').selectAll().orderBy('id').execute();
      return rows.map((row) =>
        ReviewLog.parse({
          moveId: row.move_id,
          sessionId: row.session_id,
          outcome: row.outcome,
          reviewedAt: row.reviewed_at,
        }),
      );
    },
    insert: async (log) => {
      await db
        .insertInto('review_log')
        .values({ move_id: log.moveId, session_id: log.sessionId, outcome: log.outcome, reviewed_at: log.reviewedAt })
        .execute();
    },
    deleteAll: async () => {
      await db.deleteFrom('review_log').execute();
    },
  };
}
