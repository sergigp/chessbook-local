import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { RepertoireNotFound } from '../repertoire/errors';
import { InvalidPgn, StudyNotFound } from '../repertoire/errors';
import type { ImportReport } from '@chessbook/domain/repertoire/import-report';
import type { Note } from '@chessbook/domain/repertoire/note';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { LichessStudy } from '../pgn/lichess-study';
import { parsePgnGames } from '../pgn/parse-pgn-games';
import { pgnGameMoves, type PgnPlayedMove } from '../pgn/pgn-game-moves';
import type { StudyClient } from '../../infrastructure/repositories/lichess-study-client';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import type { TransactionScope, Transactor } from '../../infrastructure/shared/transactor';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { NoteText } from '@chessbook/domain/repertoire/note-text';
import { findRepertoire } from '../repertoire/repertoire-lookup';

const MAX_NOTE_LENGTH = 4000;

export type ImportPgnError = RepertoireNotFound | InvalidPgn;

export type ImportStudyError = ImportPgnError | StudyNotFound;

export interface PgnImporterDeps {
  readonly repertoires: RepertoireRepository;
  /** Reads the stored moves and notes and writes the import in one transaction. */
  readonly transactor: Transactor;
  readonly studies: StudyClient;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** Moves merged so far while importing: what is stored or added, and the own-move conflicts found. */
interface MoveMerge {
  readonly known: ReadonlySet<string>;
  readonly ownAt: ReadonlySet<Epd>;
  readonly added: readonly RepertoireMove[];
  readonly conflicts: number;
}

export interface PgnImporter {
  /**
   * Adds every move of every game and nested variation (from the standard start) that the repertoire lacks: moves of
   * the repertoire side as own moves, the others as replies. An own move added where a different own move already
   * existed is kept as an alternative and counted as a conflict. Comments become notes (appended when different).
   * Unsupported games and illegal moves skip that game or line and are reported in `errors`.
   */
  importPgn(repertoireId: RepertoireId, pgn: string): Promise<Result<ImportReport, ImportPgnError>>;
  /** Same as `importPgn` with the PGN export of a Lichess study or chapter. */
  importStudy(repertoireId: RepertoireId, study: LichessStudy): Promise<Result<ImportReport, ImportStudyError>>;
}

export function createPgnImporter(deps: PgnImporterDeps): PgnImporter {
  return {
    importPgn: (repertoireId, pgn) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, repertoireId);
        return importInto(deps, repertoire, pgn);
      }),
    importStudy: (repertoireId, study) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, repertoireId);
        const pgn = yield* await fetchStudy(deps.studies, study);
        return importInto(deps, repertoire, pgn);
      }),
  };
}

async function fetchStudy(studies: StudyClient, study: LichessStudy): Promise<Result<string, StudyNotFound>> {
  const pgn = await studies.fetchPgn(study);
  return pgn === undefined
    ? Result.err(new StudyNotFound({ url: study.url, message: `Lichess study ${study.url} not found` }))
    : Result.ok(pgn);
}

async function importInto(
  deps: PgnImporterDeps,
  repertoire: Repertoire,
  pgn: string,
): Promise<Result<ImportReport, InvalidPgn>> {
  const games = parsePgnGames(pgn);
  if (!games.some((game) => game.moves.length > 0)) {
    return Result.err(new InvalidPgn({ message: 'No game with moves found in the PGN' }));
  }
  const played = games.map(pgnGameMoves);
  const moves = played.flatMap((game) => game.moves);
  const merge = await deps.transactor.run(async (scope) => {
    const existing = await scope.moves.listByRepertoire(repertoire.id);
    const added = newMoves(existing, moves, repertoire, deps);
    await scope.moves.insert(added.added);
    await saveNotes(scope.notes, repertoire.id, moves);
    return added;
  });
  const errors = played.flatMap((game) => game.errors);
  return Result.ok({ gamesRead: games.length, movesAdded: merge.added.length, conflicts: merge.conflicts, errors });
}

function newMoves(
  existing: readonly RepertoireMove[],
  played: readonly PgnPlayedMove[],
  repertoire: Repertoire,
  deps: Pick<PgnImporterDeps, 'clock' | 'ids'>,
): { added: RepertoireMove[]; conflicts: number } {
  const createdAt = deps.clock.now().toISOString();
  const initial: MoveMerge = {
    known: new Set(existing.map((move) => moveKey(move.epd, move.uci))),
    ownAt: new Set(existing.filter((move) => move.mine).map((move) => move.epd)),
    added: [],
    conflicts: 0,
  };
  const { added, conflicts } = played.reduce<MoveMerge>((merge, move) => {
    const key = moveKey(move.epdBefore, move.uci);
    if (merge.known.has(key)) return merge;
    const mine = move.side === repertoire.side;
    const id = RepertoireMoveId.parse(deps.ids.next());
    return {
      known: new Set([...merge.known, key]),
      ownAt: mine ? new Set([...merge.ownAt, move.epdBefore]) : merge.ownAt,
      added: [...merge.added, toRepertoireMove(move, mine, repertoire, id, createdAt)],
      conflicts: merge.conflicts + (mine && merge.ownAt.has(move.epdBefore) ? 1 : 0),
    };
  }, initial);
  return { added: [...added], conflicts };
}

function toRepertoireMove(
  move: PgnPlayedMove,
  mine: boolean,
  repertoire: Repertoire,
  id: RepertoireMoveId,
  createdAt: string,
): RepertoireMove {
  return {
    id,
    repertoireId: repertoire.id,
    epd: move.epdBefore,
    uci: move.uci,
    san: move.san,
    epdAfter: move.epdAfter,
    mine,
    source: 'import',
    disabled: false,
    createdAt,
  };
}

async function saveNotes(
  notes: TransactionScope['notes'],
  repertoireId: RepertoireId,
  played: readonly PgnPlayedMove[],
): Promise<void> {
  const current = new Map(
    (await notes.listByRepertoire(repertoireId)).map((note) => [moveKey(note.epd, note.uci), note]),
  );
  const merged = played
    .filter((move) => move.comment !== undefined)
    .reduce((next, move) => {
      const key = moveKey(move.epdBefore, move.uci);
      const base: Note = next.get(key) ?? {
        repertoireId,
        epd: move.epdBefore,
        uci: move.uci,
        text: NoteText.parse(''),
      };
      return next.set(key, { ...base, text: appendNote(base.text, move.comment ?? '') });
    }, new Map(current));
  const changed = [...merged.entries()].filter(([key, note]) => current.get(key)?.text !== note.text);
  for (const [, note] of changed) await notes.save(note);
}

/** Appends `comment` on a new line unless the note already holds it as whole line(s). */
function appendNote(text: NoteText, comment: string): NoteText {
  if (`\n${text}\n`.includes(`\n${comment}\n`)) return text;
  const appended = text === '' ? comment : `${text}\n${comment}`;
  return NoteText.parse(appended.slice(0, MAX_NOTE_LENGTH));
}

function moveKey(epd: Epd, uci: string): string {
  return `${epd} ${uci}`;
}
