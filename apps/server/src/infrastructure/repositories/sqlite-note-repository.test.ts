import { describe, expect, it } from 'vitest';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { Uci } from '@chessbook/domain/chess/uci';
import type { Note } from '@chessbook/domain/repertoire/note';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { testDatabase } from '../shared/test-database';
import { aRepertoire } from '../testing/repertoire-builder';
import { createSqliteNoteRepository } from './sqlite-note-repository';
import { createSqliteRepertoireRepository } from './sqlite-repertoire-repository';

const REP = RepertoireId.parse('rep-1');

describe('sqlite note repository', () => {
  it('should replace the text of a note saved again', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(aRepertoire());
    const notes = createSqliteNoteRepository(db);
    await notes.save(note('e2e4', 'First'));

    await notes.save(note('e2e4', 'Second'));

    expect(await notes.listByRepertoire(REP)).toEqual([note('e2e4', 'Second')]);
  });

  it('should keep an empty text as a note', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(aRepertoire());
    const notes = createSqliteNoteRepository(db);

    await notes.save(note('e2e4', ''));

    expect(await notes.listByRepertoire(REP)).toEqual([note('e2e4', '')]);
  });

  it('should delete more notes than fit in one statement and skip moves without a note', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(aRepertoire());
    const notes = createSqliteNoteRepository(db);
    const many = manyNotes(601);
    for (const saved of many) await notes.save(saved);

    await notes.delete([...many.slice(0, 600), note('h2h4', 'never saved')]);

    expect(await notes.listByRepertoire(REP)).toEqual(many.slice(600));
  });
});

function note(uci: string, text: string): Note {
  return { repertoireId: REP, epd: START_EPD, uci: Uci.parse(uci), text: NoteText.parse(text) };
}

/** `count` notes on distinct moves, sorted like `listByRepertoire` (by epd, then uci). */
function manyNotes(count: number): Note[] {
  const squares = 'abcdefg'.split('').flatMap((file) => '12345678'.split('').map((rank) => `${file}${rank}`));
  return squares
    .flatMap((from) => squares.filter((to) => to !== from).map((to) => `${from}${to}`))
    .slice(0, count)
    .toSorted()
    .map((uci) => note(uci, `note ${uci}`));
}
