import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { playUci } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { createSqliteDailyActivityRepository } from '../repositories/sqlite-daily-activity-repository';
import { createSqliteNoteRepository } from '../repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from '../repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../repositories/sqlite-repertoire-repository';
import { testDatabase } from './test-database';
import { createSqliteTransactor } from './transactor';

const NOW = '2026-11-30T12:00:00.000Z';

describe('sqlite transactor', () => {
  it('should commit every write and return the result when the work resolves', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    const activity = createSqliteDailyActivityRepository(db);

    const result = await createSqliteTransactor(db).run(async (scope) => {
      await scope.moves.insert([e4]);
      await scope.notes.save({
        repertoireId: repertoire.id,
        epd: e4.epd,
        uci: e4.uci,
        text: NoteText.parse('main line'),
      });
      await scope.activity.save({ date: '2026-11-30', movesPracticed: 3 });
      return 'committed';
    });

    expect(result).toEqual('committed');
    expect(await moves.listByRepertoire(repertoire.id)).toEqual([e4]);
    expect(await notes.listByRepertoire(repertoire.id)).toEqual([
      { repertoireId: repertoire.id, epd: e4.epd, uci: e4.uci, text: 'main line' },
    ]);
    expect(await activity.list()).toEqual([{ date: '2026-11-30', movesPracticed: 3 }]);
  });

  it('should roll back every write and rethrow when the work throws', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire);
    const moves = createSqliteRepertoireMoveRepository(db);
    const activity = createSqliteDailyActivityRepository(db);

    const run = createSqliteTransactor(db).run(async (scope) => {
      await scope.moves.insert([e4]);
      await scope.activity.save({ date: '2026-11-30', movesPracticed: 3 });
      throw new Error('halfway failure');
    });

    await expect(run).rejects.toThrow('halfway failure');
    expect(await moves.listByRepertoire(repertoire.id)).toEqual([]);
    expect(await activity.list()).toEqual([]);
  });

  it('should roll back writes when the database rejects one of them', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire);
    const moves = createSqliteRepertoireMoveRepository(db);

    const run = createSqliteTransactor(db).run(async (scope) => {
      await scope.moves.insert([e4]);
      await scope.moves.insert([{ ...e4, id: RepertoireMoveId.parse('duplicate-of-e4') }]);
    });

    await expect(run).rejects.toThrow(/UNIQUE constraint failed/);
    expect(await moves.listByRepertoire(repertoire.id)).toEqual([]);
  });

  it('should keep the previous state when a later transaction rolls back', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire);
    const moves = createSqliteRepertoireMoveRepository(db);
    const transactor = createSqliteTransactor(db);
    await transactor.run((scope) => scope.moves.insert([e4]));

    const failed = transactor.run(async (scope) => {
      await scope.moves.delete([e4.id]);
      throw new Error('undo');
    });

    await expect(failed).rejects.toThrow('undo');
    expect(await moves.listByRepertoire(repertoire.id)).toEqual([e4]);
  });

  it('should make queries outside the transaction wait for it to finish', async () => {
    const db = await testDatabase();
    await createSqliteRepertoireRepository(db).insert(repertoire);
    const moves = createSqliteRepertoireMoveRepository(db);
    const gate = deferred();

    const run = createSqliteTransactor(db).run(async (scope) => {
      await scope.moves.insert([e4]);
      await gate.promise;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const outside = moves.listByRepertoire(repertoire.id);
    gate.resolve();
    await run;

    expect(await outside).toEqual([e4]);
  });
});

const repertoire: Repertoire = {
  id: 'white-1' as RepertoireId,
  name: RepertoireName.parse('White openings'),
  side: 'white',
  createdAt: NOW,
};

const e4: RepertoireMove = moveFromStart('move-e4', 'e2e4' as Uci);

function moveFromStart(id: string, uci: Uci): RepertoireMove {
  const played = playUci(START_EPD, uci);
  if (!played) throw new Error(`illegal ${uci}`);
  return {
    id: RepertoireMoveId.parse(id),
    repertoireId: repertoire.id,
    epd: START_EPD,
    uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: true,
    source: 'manual',
    disabled: false,
    createdAt: NOW,
  };
}

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
