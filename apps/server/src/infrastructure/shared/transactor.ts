import {
  createSqliteDailyActivityRepository,
  type DailyActivityRepository,
} from '../repositories/sqlite-daily-activity-repository';
import { createSqliteGameRepository, type GameRepository } from '../repositories/sqlite-game-repository';
import { createSqliteNoteRepository, type NoteRepository } from '../repositories/sqlite-note-repository';
import {
  createSqlitePracticeSessionRepository,
  type PracticeSessionRepository,
} from '../repositories/sqlite-practice-session-repository';
import {
  createSqliteRepertoireMoveRepository,
  type RepertoireMoveRepository,
} from '../repositories/sqlite-repertoire-move-repository';
import {
  createSqliteReviewLogRepository,
  type ReviewLogRepository,
} from '../repositories/sqlite-review-log-repository';
import { createSqliteSettingsRepository, type SettingsRepository } from '../repositories/sqlite-settings-repository';
import { createSqliteSrsCardRepository, type SrsCardRepository } from '../repositories/sqlite-srs-card-repository';
import type { Database } from './database';

/** Repositories bound to one transaction. */
export interface TransactionScope {
  readonly games: GameRepository;
  readonly moves: RepertoireMoveRepository;
  readonly notes: NoteRepository;
  readonly sessions: PracticeSessionRepository;
  readonly cards: SrsCardRepository;
  readonly logs: ReviewLogRepository;
  readonly activity: DailyActivityRepository;
  readonly settings: SettingsRepository;
}

export interface Transactor {
  /**
   * Runs `work` in one SQLite transaction: commits when it resolves, rolls back when it throws. The single connection
   * is held until then, so other queries (and other transactions) wait instead of interleaving.
   */
  run<T>(work: (scope: TransactionScope) => Promise<T>): Promise<T>;
}

export function createSqliteTransactor(db: Database): Transactor {
  return {
    run: (work) =>
      db.transaction().execute((trx) =>
        work({
          games: createSqliteGameRepository(trx),
          moves: createSqliteRepertoireMoveRepository(trx),
          notes: createSqliteNoteRepository(trx),
          sessions: createSqlitePracticeSessionRepository(trx),
          cards: createSqliteSrsCardRepository(trx),
          logs: createSqliteReviewLogRepository(trx),
          activity: createSqliteDailyActivityRepository(trx),
          settings: createSqliteSettingsRepository(trx),
        }),
      ),
  };
}
