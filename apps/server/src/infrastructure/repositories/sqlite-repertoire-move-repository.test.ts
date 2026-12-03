import { describe, expect, it } from 'vitest';
import { Uci } from '@chessbook/domain/chess/uci';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { testDatabase } from '../shared/test-database';
import { aRepertoire, aRepertoireMove } from '../testing/repertoire-builder';
import { anSrsCard } from '../testing/srs-card-builder';
import { createSqliteNoteRepository } from './sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from './sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from './sqlite-repertoire-repository';
import { createSqliteSrsCardRepository } from './sqlite-srs-card-repository';
import { NoteText } from '@chessbook/domain/repertoire/note-text';

const REP = RepertoireId.parse('rep-1');

describe('sqlite repertoire move repository', () => {
  it('should insert and delete more moves than fit in one statement', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(aRepertoire());
    const moves = createSqliteRepertoireMoveRepository(db);
    const many = manyMoves(1201);

    await moves.insert(many);
    const stored = await moves.listByRepertoire(REP);
    await moves.delete(many.slice(0, 1200).map((move) => move.id));

    expect({ stored, left: await moves.listByRepertoire(REP) }).toEqual({ stored: many, left: many.slice(1200) });
  });

  it('should reject a move already stored at the same position', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(aRepertoire());
    const moves = createSqliteRepertoireMoveRepository(db);
    await moves.insert([aRepertoireMove({ id: 'move-1' })]);

    await expect(moves.insert([aRepertoireMove({ id: 'move-2' })])).rejects.toThrow(/UNIQUE constraint failed/);
    expect(await moves.listByRepertoire(REP)).toEqual([aRepertoireMove({ id: 'move-1' })]);
  });

  it('should delete the cards of deleted moves and keep their notes', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(aRepertoire());
    const moves = createSqliteRepertoireMoveRepository(db);
    const cards = createSqliteSrsCardRepository(db);
    const notes = createSqliteNoteRepository(db);
    const move = aRepertoireMove();
    await moves.insert([move]);
    await cards.save(anSrsCard({ moveId: move.id }));
    const note = { repertoireId: REP, epd: move.epd, uci: move.uci, text: NoteText.parse('Main line') };
    await notes.save(note);

    await moves.delete([move.id]);

    expect({
      card: await cards.findByMoveId(move.id),
      notes: await notes.listByRepertoire(REP),
    }).toEqual({ card: undefined, notes: [note] });
  });
});

/** `count` distinct moves of `rep-1` from the start position, in insertion order. */
function manyMoves(count: number): RepertoireMove[] {
  const squares = 'abcdefgh'.split('').flatMap((file) => '12345678'.split('').map((rank) => `${file}${rank}`));
  const ucis = squares.flatMap((from) => squares.filter((to) => to !== from).map((to) => `${from}${to}`));
  return ucis
    .slice(0, count)
    .map((uci, index) => aRepertoireMove({ id: `move-${index}`, uci: Uci.parse(uci), san: 'Xx' }));
}
