import { Note } from '@chessbook/domain/repertoire/note';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { Database } from '../shared/database';

export interface NoteRepository {
  listByRepertoire(repertoireId: RepertoireId): Promise<Note[]>;
  /** Upserts; an empty text deletes the note. */
  save(note: Note): Promise<void>;
}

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
      if (note.text.trim() === '') {
        await db
          .deleteFrom('note')
          .where('repertoire_id', '=', note.repertoireId)
          .where('epd', '=', note.epd)
          .where('uci', '=', note.uci)
          .execute();
        return;
      }
      await db
        .insertInto('note')
        .values({ repertoire_id: note.repertoireId, epd: note.epd, uci: note.uci, text: note.text })
        .onConflict((c) => c.columns(['repertoire_id', 'epd', 'uci']).doUpdateSet({ text: note.text }))
        .execute();
    },
  };
}
