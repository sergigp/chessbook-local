import { createSqliteNoteRepository, type NoteRepository } from '../repositories/sqlite-note-repository';
import {
  createSqliteRepertoireMoveRepository,
  type RepertoireMoveRepository,
} from '../repositories/sqlite-repertoire-move-repository';
import type { Database } from './database';

/** Repositories bound to one transaction. */
export interface TransactionScope {
  readonly moves: RepertoireMoveRepository;
  readonly notes: NoteRepository;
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
      db
        .transaction()
        .execute((trx) =>
          work({ moves: createSqliteRepertoireMoveRepository(trx), notes: createSqliteNoteRepository(trx) }),
        ),
  };
}
