import { describe, expect, it } from 'vitest';
import { RepertoireName } from '@chessbook/domain/repertoire/repertoire-name';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import fc from 'fast-check';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Note } from '@chessbook/domain/repertoire/note';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { createSqliteNoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import { createSqliteRepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import { createSqliteRepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import { fixedClock } from '../../infrastructure/shared/clock';
import { sequentialIds } from '../../infrastructure/shared/id-generator';
import { testDatabase } from '../../infrastructure/shared/test-database';
import { createSqliteTransactor } from '../../infrastructure/shared/transactor';
import { fakeStudyClient } from '../../infrastructure/testing/fake-study-client';
import { randomLines, randomSide, repertoireMovesOf } from '../../infrastructure/testing/random-repertoire';
import { createPgnExporter } from './pgn-exporter';
import { createPgnImporter } from './pgn-importer';

const NOW = '2026-11-30T12:00:00.000Z';
const WORD = fc.stringMatching(/^[A-Za-z0-9!?.,'{}-]{1,8}$/);

describe('pgn export and import round trip', () => {
  it('should import into an empty repertoire the enabled moves and notes it exported, as pgn comments', async () => {
    await fc.assert(
      fc.asyncProperty(
        randomLines(5, 8),
        randomSide(),
        fc.array(fc.boolean(), { minLength: 40, maxLength: 40 }),
        fc.array(fc.option(fc.array(WORD, { minLength: 1, maxLength: 6 }), { nil: undefined }), {
          minLength: 40,
          maxLength: 40,
        }),
        async (lines, side, disabledFlags, noteWords) => {
          const db = await testDatabase();
          const repertoires = createSqliteRepertoireRepository(db);
          const moves = createSqliteRepertoireMoveRepository(db);
          const notes = createSqliteNoteRepository(db);
          const source = { ...repertoire('source', side) };
          const target = { ...repertoire('target', side) };
          await repertoires.insert(source);
          await repertoires.insert(target);
          const stored = repertoireMovesOf(side, lines, { repertoireId: source.id }).map((move, index) => ({
            ...move,
            disabled: disabledFlags[index % disabledFlags.length]!,
          }));
          await moves.insert(stored);
          const storedNotes = stored.flatMap((move, index): Note[] => {
            const words = noteWords[index % noteWords.length];
            return words
              ? [{ repertoireId: source.id, epd: move.epd, uci: move.uci, text: NoteText.parse(words.join(' ')) }]
              : [];
          });
          for (const note of storedNotes) await notes.save(note);
          const exporter = createPgnExporter({ repertoires, moves, notes });
          const importer = createPgnImporter({
            repertoires,
            transactor: createSqliteTransactor(db),
            studies: fakeStudyClient(),
            clock: fixedClock(NOW),
            ids: sequentialIds(),
          });

          const exported = await exporter.exportPgn(source.id);
          const imported = await importer.importPgn(target.id, exported.unwrap().pgn);

          const expectedMoves = enabledReachable(stored);
          const expectedKeys = new Set(expectedMoves.map((move) => edge(move)));
          // a PGN without moves is rejected as invalid, and imports nothing
          expect(imported.isOk()).toEqual(expectedMoves.length > 0);
          expect((await moves.listByRepertoire(target.id)).map(shape).toSorted()).toEqual(
            expectedMoves.map(shape).toSorted(),
          );
          expect((await notes.listByRepertoire(target.id)).map(noteShape).toSorted()).toEqual(
            storedNotes
              .filter((note) => expectedKeys.has(`${note.epd}|${note.uci}`))
              .map((note) => ({ ...note, text: NoteText.parse(asPgnComment(note.text)) }))
              .filter((note) => note.text !== '')
              .map(noteShape)
              .toSorted(),
          );
          await db.destroy();
        },
      ),
      { numRuns: 60 },
    );
  });
});

function repertoire(id: string, side: Repertoire['side']): Repertoire {
  return { id: id as RepertoireId, name: RepertoireName.parse(`Round trip ${id}`), side, createdAt: NOW };
}

/** Enabled moves reachable from the start through enabled moves: what an export can contain. */
function enabledReachable(moves: readonly RepertoireMove[]): RepertoireMove[] {
  const enabled = moves.filter((move) => !move.disabled);
  const reached = new Set<Epd>([START_EPD]);
  for (let grew = true; grew;) {
    grew = false;
    for (const move of enabled) {
      if (reached.has(move.epd) && !reached.has(move.epdAfter)) {
        reached.add(move.epdAfter);
        grew = true;
      }
    }
  }
  return enabled.filter((move) => reached.has(move.epd));
}

function edge(move: RepertoireMove): string {
  return `${move.epd}|${move.uci}`;
}

function shape(move: RepertoireMove): string {
  return `${edge(move)}|${move.san}|${move.epdAfter}|${move.mine}`;
}

/** PGN comments cannot hold `}` (dropped on export) and their spacing is normalised on import. */
function asPgnComment(text: string): string {
  return text.replaceAll('}', '').replace(/\s+/g, ' ').trim();
}

function noteShape(note: Note): string {
  return `${note.epd}|${note.uci}|${note.text}`;
}
