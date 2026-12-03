import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import { START_EPD } from '@chessbook/domain/chess/epd';
import { epdAfterLine, playLine } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { MoveSource } from '@chessbook/domain/repertoire/move-source';
import type { Note } from '@chessbook/domain/repertoire/note';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { sql } from 'kysely';
import { createPgnExporter } from '../../domain/services/pgn-exporter';
import { createPgnImporter } from '../../domain/services/pgn-importer';
import { createSqliteNoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { fixedClock } from '../../infrastructure/shared/clock';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { openDatabaseUnmigrated } from '../../infrastructure/testing/unmigrated-database';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { fakeStudyClient } from '../../infrastructure/testing/fake-study-client';
import { importsRouter } from './imports';

const NOW = '2026-11-30T12:00:00.000Z';
const EARLIER = '2026-11-29T12:00:00.000Z';

describe('imports routes', () => {
  it('should import every game and variation', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/rep-1/import', post({ pgn: '1. e4 e5 (1... c5 2. Nf3) 2. Nf3 *\n\n1. d4 *' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { gamesRead: 2, movesAdded: 6, conflicts: 1, errors: [] },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual(
      importedMoves('rep-1', 'white', [['e2e4', 'e7e5', 'g1f3'], ['e2e4', 'c7c5', 'g1f3'], ['d2d4']]),
    );
  });

  it('should import the other side moves as replies for a black repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'black'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/rep-1/import', post({ pgn: '1. e4 c5 2. Nf3 d6 *' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { gamesRead: 1, movesAdded: 4, conflicts: 0, errors: [] },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual(
      importedMoves('rep-1', 'black', [['e2e4', 'c7c5', 'g1f3', 'd7d6']]),
    );
  });

  it('should skip stored moves and count conflicting own moves', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const stored = repertoireMoves('rep-1', 'white', [['e2e4', 'e7e5']], { source: 'manual', createdAt: EARLIER });
    await moves.insert(stored);
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/rep-1/import', post({ pgn: '1. d4 *\n\n1. e4 e5 2. Nf3 *' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { gamesRead: 2, movesAdded: 2, conflicts: 1, errors: [] },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual([
      ...stored,
      ...importedMoves('rep-1', 'white', [['d2d4']]),
      { ...importedMoves('rep-1', 'white', [['e2e4', 'e7e5', 'g1f3']])[2]!, id: 'id-2' },
    ]);
  });

  it('should save comments as notes and append them to different notes', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    await notes.save(note('rep-1', [], 'e2e4', 'King pawn'));
    await notes.save(note('rep-1', ['e2e4', 'e7e5'], 'g1f3', 'Develop'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request(
      '/rep-1/import',
      post({ pgn: '1. e4 { Best by test } e5 { [%cal Gg1f3] Symmetric } 2. Nf3 { Develop } *' }),
    );

    expect(response.status).toEqual(200);
    expect(await notes.listByRepertoire(repId('rep-1'))).toEqual(
      sortNotes([
        note('rep-1', [], 'e2e4', 'King pawn\nBest by test'),
        note('rep-1', ['e2e4'], 'e7e5', 'Symmetric'),
        note('rep-1', ['e2e4', 'e7e5'], 'g1f3', 'Develop'),
      ]),
    );
  });

  it('should append a comment that an existing note only holds as part of a line', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    await notes.save(note('rep-1', [], 'e2e4', 'King pawn\nBest by test'));
    await notes.save(note('rep-1', ['e2e4', 'e7e5'], 'g1f3', 'Avoid e4 here'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/rep-1/import', post({ pgn: '1. e4 { Best by test } e5 2. Nf3 { e4 } *' }));

    expect(response.status).toEqual(200);
    expect(await notes.listByRepertoire(repId('rep-1'))).toEqual(
      sortNotes([
        note('rep-1', [], 'e2e4', 'King pawn\nBest by test'),
        note('rep-1', ['e2e4', 'e7e5'], 'g1f3', 'Avoid e4 here\ne4'),
      ]),
    );
  });

  it('should ignore a pgn imported twice', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });
    const pgn = '1. e4 { Best by test } e5 *';
    await app.request('/rep-1/import', post({ pgn }));

    const response = await app.request('/rep-1/import', post({ pgn }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { gamesRead: 1, movesAdded: 0, conflicts: 0, errors: [] },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual(importedMoves('rep-1', 'white', [['e2e4', 'e7e5']]));
    expect(await notes.listByRepertoire(repId('rep-1'))).toEqual([note('rep-1', [], 'e2e4', 'Best by test')]);
  });

  it('should import the same pgn twice at once without duplicating moves', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });
    const pgn = '1. e4 { Best by test } e5 *';

    const responses = await Promise.all([
      app.request('/rep-1/import', post({ pgn })),
      app.request('/rep-1/import', post({ pgn })),
    ]);

    expect(await Promise.all(responses.map(async (r) => ({ status: r.status, body: await r.json() })))).toEqual([
      { status: 200, body: { gamesRead: 1, movesAdded: 2, conflicts: 0, errors: [] } },
      { status: 200, body: { gamesRead: 1, movesAdded: 0, conflicts: 0, errors: [] } },
    ]);
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual(importedMoves('rep-1', 'white', [['e2e4', 'e7e5']]));
    expect(await notes.listByRepertoire(repId('rep-1'))).toEqual([note('rep-1', [], 'e2e4', 'Best by test')]);
  });

  it('should keep no imported move when saving the notes fails', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    await sql`CREATE TRIGGER note_fails BEFORE INSERT ON note BEGIN SELECT RAISE(ABORT, 'note write failed'); END`.execute(
      db,
    );
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });

    await expect(importer.importPgn(repId('rep-1'), '1. e4 { Best by test } e5 *')).rejects.toThrow();

    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual([]);
  });

  it('should report skipped games and illegal lines', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });
    const pgn = '[FEN "8/8/8/8/8/8/k7/7K w - - 0 1"]\n\n1. Kg2 *\n\n[Event "Main"]\n\n1. e4 e5 2. Ke3 Nc6 *';

    const response = await app.request('/rep-1/import', post({ pgn }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: {
        gamesRead: 2,
        movesAdded: 2,
        conflicts: 0,
        errors: [
          'Game 1: skipped, it does not start from the standard position',
          'Game 2 (Main): illegal move 2. Ke3, rest of the line skipped',
        ],
      },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual(importedMoves('rep-1', 'white', [['e2e4', 'e7e5']]));
  });

  it('should import a lichess study', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const studies = fakeStudyClient({ 'AbCd1234/XyZ98765': '[Event "Study: Italian"]\n\n1. e4 e5 2. Nf3 *' });
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies,
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request(
      '/rep-1/import',
      post({ studyUrl: 'https://lichess.org/study/AbCd1234/XyZ98765' }),
    );

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 200,
      body: { gamesRead: 1, movesAdded: 3, conflicts: 0, errors: [] },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual(
      importedMoves('rep-1', 'white', [['e2e4', 'e7e5', 'g1f3']]),
    );
    expect(studies.requests).toEqual(['AbCd1234/XyZ98765']);
  });

  it('should fail to import an unknown study', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/rep-1/import', post({ studyUrl: 'https://lichess.org/study/AbCd1234' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 422,
      body: { error: 'Lichess study https://lichess.org/study/AbCd1234 not found' },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual([]);
  });

  it('should fail to import a text without games', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white'));
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/rep-1/import', post({ pgn: 'hello world' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 422,
      body: { error: 'No game with moves found in the PGN' },
    });
    expect(await moves.listByRepertoire(repId('rep-1'))).toEqual([]);
  });

  it('should fail to import into an unknown repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/missing/import', post({ pgn: '1. e4 *' }));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Repertoire missing not found' },
    });
  });

  it.each([
    ['a study url of another site', { studyUrl: 'https://example.com/study/AbCd1234' }, 'Invalid Lichess study URL'],
    ['an empty pgn', { pgn: '' }, 'Too small: expected string to have >=1 characters'],
    ['both pgn and study url', { pgn: '1. e4 *', studyUrl: 'https://lichess.org/study/AbCd1234' }, 'Invalid input'],
    ['no source', {}, 'Invalid input'],
  ])('should fail to import with %s', async (_, body, issue) => {
    const db = await openDatabaseUnmigrated();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    const importer = createPgnImporter({
      repertoires,
      transactor: createSqliteTransactor(db),
      studies: fakeStudyClient(),
      clock: fixedClock(NOW),
      ids: sequentialIds(),
    });
    const app = importsRouter({ importer, exporter: createPgnExporter({ repertoires, moves, notes }) });

    const response = await app.request('/rep-1/import', post(body));

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 400,
      body: { error: `Invalid request: ${issue}` },
    });
  });

  it('should export a repertoire as pgn', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('rep-1', 'white', 'Italian "Giuoco"'));
    await moves.insert(
      repertoireMoves('rep-1', 'white', [
        ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'],
        ['e2e4', 'c7c5', 'g1f3'],
      ]),
    );
    await notes.save(note('rep-1', ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'f1c4', 'Giuoco piano'));
    const app = importsRouter({
      importer: createPgnImporter({
        repertoires,
        transactor: createSqliteTransactor(db),
        studies: fakeStudyClient(),
        clock: fixedClock(NOW),
        ids: sequentialIds(),
      }),
      exporter: createPgnExporter({ repertoires, moves, notes }),
    });

    const response = await app.request('/rep-1/export');

    expect({
      status: response.status,
      contentType: response.headers.get('content-type'),
      disposition: response.headers.get('content-disposition'),
      body: await response.text(),
    }).toEqual({
      status: 200,
      contentType: 'text/plain; charset=UTF-8',
      disposition: 'attachment; filename="Italian _Giuoco_.pgn"',
      body: '[Event "Italian \\"Giuoco\\""]\n[Result "*"]\n\n1. e4 e5 ( 1... c5 2. Nf3 ) 2. Nf3 Nc6 3. Bc4 { Giuoco piano } *\n',
    });
  });

  it('should fail to export an unknown repertoire', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    const app = importsRouter({
      importer: createPgnImporter({
        repertoires,
        transactor: createSqliteTransactor(db),
        studies: fakeStudyClient(),
        clock: fixedClock(NOW),
        ids: sequentialIds(),
      }),
      exporter: createPgnExporter({ repertoires, moves, notes }),
    });

    const response = await app.request('/missing/export');

    expect({ status: response.status, body: await response.json() }).toEqual({
      status: 404,
      body: { error: 'Repertoire missing not found' },
    });
  });

  it('should reproduce the same moves and notes when exported and imported back', async () => {
    const db = await testDatabase();
    const repertoires = createSqliteRepertoireRepository(db);
    const moves = createSqliteRepertoireMoveRepository(db);
    const notes = createSqliteNoteRepository(db);
    await repertoires.insert(repertoire('source', 'black'));
    await repertoires.insert(repertoire('target', 'black'));
    await moves.insert(
      repertoireMoves('source', 'black', [
        ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4'],
        ['e2e4', 'c7c5', 'b1c3', 'b8c6'],
        ['d2d4', 'g8f6', 'c2c4', 'e7e6'],
        ['c2c4', 'g8f6', 'd2d4', 'e7e6'],
        ['e2e4', 'e7e5'],
      ]),
    );
    await notes.save(note('source', ['e2e4'], 'c7c5', 'Najdorf bound\nor not'));
    const app = importsRouter({
      importer: createPgnImporter({
        repertoires,
        transactor: createSqliteTransactor(db),
        studies: fakeStudyClient(),
        clock: fixedClock(NOW),
        ids: sequentialIds(),
      }),
      exporter: createPgnExporter({ repertoires, moves, notes }),
    });

    const pgn = await (await app.request('/source/export')).text();
    const response = await app.request('/target/import', post({ pgn }));

    expect(response.status).toEqual(200);
    const edges = async (id: string) =>
      new Set((await moves.listByRepertoire(repId(id))).map((move) => `${move.epd}|${move.uci}|${move.mine}`));
    expect(await edges('target')).toEqual(await edges('source'));
    expect(await notes.listByRepertoire(repId('target'))).toEqual([
      note('target', ['e2e4'], 'c7c5', 'Najdorf bound\nor not'),
    ]);
  });
});

function repId(id: string): RepertoireId {
  return id as RepertoireId;
}

function repertoire(id: string, side: Side, name = 'My repertoire'): Repertoire {
  return { id: repId(id), name: RepertoireName.parse(name), side, createdAt: EARLIER };
}

function post(body: unknown): RequestInit {
  return { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } };
}

/** Moves of the lines in first-seen order, ids `id-1…` as the importer assigns them. */
function importedMoves(id: string, side: Side, lines: string[][]): RepertoireMove[] {
  return repertoireMoves(id, side, lines, { source: 'import', createdAt: NOW }).map((move, index) => ({
    ...move,
    id: RepertoireMoveId.parse(`id-${index + 1}`),
  }));
}

function repertoireMoves(
  id: string,
  side: Side,
  lines: string[][],
  options: { source: MoveSource; createdAt: string } = { source: 'manual', createdAt: EARLIER },
): RepertoireMove[] {
  const played = lines.flatMap((line) => playLine(line as Uci[]) ?? []);
  return played
    .filter(
      (move, index) =>
        played.findIndex((other) => other.epdBefore === move.epdBefore && other.uci === move.uci) === index,
    )
    .map((move, index) => ({
      id: RepertoireMoveId.parse(`${id}-move-${index + 1}`),
      repertoireId: repId(id),
      epd: move.epdBefore,
      uci: move.uci,
      san: move.san,
      epdAfter: move.epdAfter,
      mine: move.side === side,
      source: options.source,
      disabled: false,
      createdAt: options.createdAt,
    }));
}

function note(id: string, before: string[], uci: string, text: string): Note {
  return {
    repertoireId: repId(id),
    epd: epdAfterLine(before as Uci[]) ?? START_EPD,
    uci: uci as Uci,
    text: NoteText.parse(text),
  };
}

function sortNotes(notes: Note[]): Note[] {
  return notes.toSorted((a, b) => (a.epd + a.uci < b.epd + b.uci ? -1 : 1));
}
