import { DailyActivity } from '../../domain/practice/daily-activity';
import type { Database } from '../shared/database';

export interface DailyActivityRepository {
  /** Every day with activity, oldest first. */
  list(): Promise<DailyActivity[]>;
  find(date: string): Promise<DailyActivity | undefined>;
  /** Upsert by date. */
  save(activity: DailyActivity): Promise<void>;
}

export function createSqliteDailyActivityRepository(db: Database): DailyActivityRepository {
  return {
    list: async () => {
      const rows = await db.selectFrom('daily_activity').selectAll().orderBy('date').execute();
      return rows.map((row) => DailyActivity.parse({ date: row.date, movesPracticed: row.moves_practiced }));
    },
    find: async (date) => {
      const row = await db.selectFrom('daily_activity').selectAll().where('date', '=', date).executeTakeFirst();
      return row && DailyActivity.parse({ date: row.date, movesPracticed: row.moves_practiced });
    },
    save: async (activity) => {
      await db
        .insertInto('daily_activity')
        .values({ date: activity.date, moves_practiced: activity.movesPracticed })
        .onConflict((c) => c.column('date').doUpdateSet({ moves_practiced: activity.movesPracticed }))
        .execute();
    },
  };
}
