import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { SrsCard } from '../../domain/practice/srs-card';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';

export interface SrsCardRepository {
  listByRepertoire(repertoireId: RepertoireId): Promise<SrsCard[]>;
  listAll(): Promise<SrsCard[]>;
  findByMoveId(moveId: string): Promise<SrsCard | undefined>;
  /** Upsert by moveId. */
  save(card: SrsCard): Promise<void>;
  deleteAll(): Promise<void>;
}

export function createSqliteSrsCardRepository(db: Database): SrsCardRepository {
  return {
    listByRepertoire: async (repertoireId) => {
      const rows = await db
        .selectFrom('srs_card')
        .innerJoin('repertoire_move', 'repertoire_move.id', 'srs_card.move_id')
        .selectAll('srs_card')
        .where('repertoire_move.repertoire_id', '=', repertoireId)
        .orderBy('srs_card.move_id')
        .execute();
      return rows.map(toCard);
    },
    listAll: async () => (await db.selectFrom('srs_card').selectAll().orderBy('move_id').execute()).map(toCard),
    findByMoveId: async (moveId) => {
      const row = await db.selectFrom('srs_card').selectAll().where('move_id', '=', moveId).executeTakeFirst();
      return row && toCard(row);
    },
    save: async (card) => {
      const row = toRow(card);
      await db
        .insertInto('srs_card')
        .values(row)
        .onConflict((c) => c.column('move_id').doUpdateSet(row))
        .execute();
    },
    deleteAll: async () => {
      await db.deleteFrom('srs_card').execute();
    },
  };
}

function toCard(row: DatabaseSchema['srs_card']): SrsCard {
  return SrsCard.parse({
    moveId: row.move_id,
    state: row.state,
    stability: row.stability,
    difficulty: row.difficulty,
    dueAt: row.due_at,
    lastReviewAt: row.last_review_at ?? undefined,
    reps: row.reps,
    lapses: row.lapses,
    learningSteps: row.learning_steps,
    scheduledDays: row.scheduled_days,
  });
}

function toRow(card: SrsCard): DatabaseSchema['srs_card'] {
  return {
    move_id: card.moveId,
    state: card.state,
    stability: card.stability,
    difficulty: card.difficulty,
    due_at: card.dueAt,
    last_review_at: card.lastReviewAt ?? null,
    reps: card.reps,
    lapses: card.lapses,
    learning_steps: card.learningSteps,
    scheduled_days: card.scheduledDays,
  };
}
