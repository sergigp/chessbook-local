import { ReviewLog } from '../../domain/practice/review-log';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';

export interface ReviewLogRepository {
  /** Every log in insertion order. */
  list(): Promise<ReviewLog[]>;
  /** Logs of one move in insertion order. */
  listByMove(moveId: string): Promise<ReviewLog[]>;
  insert(log: ReviewLog): Promise<void>;
  deleteAll(): Promise<void>;
}

export function createSqliteReviewLogRepository(db: Database): ReviewLogRepository {
  return {
    list: async () => (await db.selectFrom('review_log').selectAll().orderBy('id').execute()).map(toLog),
    listByMove: async (moveId) =>
      (await db.selectFrom('review_log').selectAll().where('move_id', '=', moveId).orderBy('id').execute()).map(toLog),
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

function toLog(row: Omit<DatabaseSchema['review_log'], 'id'>): ReviewLog {
  return ReviewLog.parse({
    moveId: row.move_id,
    sessionId: row.session_id,
    outcome: row.outcome,
    reviewedAt: row.reviewed_at,
  });
}
