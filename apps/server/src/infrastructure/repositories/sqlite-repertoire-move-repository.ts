import type { Epd } from '@chessbook/domain/chess/epd';
import type { Uci } from '@chessbook/domain/chess/uci';
import { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { sql } from 'kysely';
import type { Database } from '../shared/database';
import type { DatabaseSchema } from '../shared/database-schema';
import { chunks } from '../shared/chunks';

export interface RepertoireMoveRepository {
  /** Every move of a repertoire, ordered by creation. */
  listByRepertoire(repertoireId: RepertoireId): Promise<RepertoireMove[]>;
  listAt(repertoireId: RepertoireId, epd: Epd): Promise<RepertoireMove[]>;
  find(repertoireId: RepertoireId, epd: Epd, uci: Uci): Promise<RepertoireMove | undefined>;
  insert(moves: readonly RepertoireMove[]): Promise<void>;
  save(move: RepertoireMove): Promise<void>;
  /** Deletes the moves (their cards and reviews cascade; notes are kept). */
  delete(ids: readonly string[]): Promise<void>;
}

export function createSqliteRepertoireMoveRepository(db: Database): RepertoireMoveRepository {
  const base = () =>
    db
      .selectFrom('repertoire_move')
      .selectAll()
      .orderBy('created_at')
      .orderBy(sql`rowid`);
  return {
    listByRepertoire: async (repertoireId) =>
      (await base().where('repertoire_id', '=', repertoireId).execute()).map(toMove),
    listAt: async (repertoireId, epd) =>
      (await base().where('repertoire_id', '=', repertoireId).where('epd', '=', epd).execute()).map(toMove),
    find: async (repertoireId, epd, uci) => {
      const row = await base()
        .where('repertoire_id', '=', repertoireId)
        .where('epd', '=', epd)
        .where('uci', '=', uci)
        .executeTakeFirst();
      return row && toMove(row);
    },
    insert: async (moves) => {
      if (moves.length === 0) return;
      for (const chunk of chunks(moves.map(toRow), 500)) {
        await db.insertInto('repertoire_move').values(chunk).execute();
      }
    },
    save: async (move) => {
      await db.updateTable('repertoire_move').set(toRow(move)).where('id', '=', move.id).execute();
    },
    delete: async (ids) => {
      for (const chunk of chunks([...ids], 500)) {
        await db.deleteFrom('repertoire_move').where('id', 'in', chunk).execute();
      }
    },
  };
}

function toMove(row: DatabaseSchema['repertoire_move']): RepertoireMove {
  return RepertoireMove.parse({
    id: row.id,
    repertoireId: row.repertoire_id,
    epd: row.epd,
    uci: row.uci,
    san: row.san,
    epdAfter: row.epd_after,
    mine: row.mine === 1,
    source: row.source,
    disabled: row.disabled === 1,
    createdAt: row.created_at,
  });
}

function toRow(move: RepertoireMove): DatabaseSchema['repertoire_move'] {
  return {
    id: move.id,
    repertoire_id: move.repertoireId,
    epd: move.epd,
    uci: move.uci,
    san: move.san,
    epd_after: move.epdAfter,
    mine: move.mine ? 1 : 0,
    source: move.source,
    disabled: move.disabled ? 1 : 0,
    created_at: move.createdAt,
  };
}
