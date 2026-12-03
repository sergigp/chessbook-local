import { Note } from '@chessbook/domain/repertoire/note';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { Database } from '../shared/database';
import { chunks } from '../shared/chunks';

export interface NoteRepository {
  listByRepertoire(repertoireId: RepertoireId): Promise<Note[]>;
  /** Upserts. */
  save(note: Note): Promise<void>;
  /** Deletes the notes of these moves; a move without a note is skipped. */
  delete(keys: readonly NoteKey[]): Promise<void>;
}

/** A note is identified by the move it annotates. */
export type NoteKey = Pick<Note, 'repertoireId' | 'epd' | 'uci'>;

export function createSqliteNoteRepository(db: Database): NoteRepository {
  return {
    listByRepertoire: async (repertoireId) => {
      const rows = await db
        .selectFrom('note')
        .selectAll()
        .where('repertoire_id', '=', repertoireId)
        .orderBy('epd')
        .orderBy('uci')
        .execute();
      return rows.map((row) =>
        Note.parse({ repertoireId: row.repertoire_id, epd: row.epd, uci: row.uci, text: row.text }),
      );
    },
    save: async (note) => {
      await db
        .insertInto('note')
        .values({ repertoire_id: note.repertoireId, epd: note.epd, uci: note.uci, text: note.text })
        .onConflict((c) => c.columns(['repertoire_id', 'epd', 'uci']).doUpdateSet({ text: note.text }))
        .execute();
    },
    delete: async (keys) => {
      for (const chunk of chunks([...keys], 500)) {
        await db
          .deleteFrom('note')
          .where((eb) =>
            eb.or(
              chunk.map((key) =>
                eb.and([eb('repertoire_id', '=', key.repertoireId), eb('epd', '=', key.epd), eb('uci', '=', key.uci)]),
              ),
            ),
          )
          .execute();
      }
    },
  };
}
