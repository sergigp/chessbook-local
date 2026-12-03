import { Result } from 'better-result';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { IllegalLine, MoveNotFound, UndoUnavailable, type RepertoireNotFound } from '../repertoire/errors';
import type { RemoveMoveResult } from '../repertoire/remove-move-result';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { withDisabled, type RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { newRepertoireMove } from '../repertoire/new-move';
import type { RemovedMove } from '../repertoire/removed-move';
import { buildRepertoireGraph, withOrphans } from '../repertoire/repertoire-graph';
import type { RemovedMoveStash } from '../../infrastructure/repositories/in-memory-removed-move-stash';
import type { NoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import type { TransactionScope, Transactor } from '../../infrastructure/shared/transactor';
import { findRepertoire } from '../repertoire/repertoire-lookup';
import { removeMoves } from '../repertoire/move-removal';
import type { NoteText } from '@chessbook/domain/repertoire/note-text';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';

export type AddLineError = RepertoireNotFound | IllegalLine;

export type EditMoveError = RepertoireNotFound | MoveNotFound;

export type RestoreMoveError = RepertoireNotFound | UndoUnavailable;

export interface MoveEditor {
  /** Plays `line` from the start and saves every ply not stored yet (manual). A new own move is an alternative. */
  addLine(id: RepertoireId, line: Line): Promise<Result<RepertoireDelta, AddLineError>>;
  /**
   * Removes the move and every move no longer reachable from the start. A single removed move is stashed with its
   * card, reviews and note, and `undoToken` restores it.
   */
  removeMove(id: RepertoireId, epd: Epd, uci: Uci): Promise<Result<RemoveMoveResult, EditMoveError>>;
  /** Puts back the move removed with `token` exactly as it was. */
  restoreMove(id: RepertoireId, token: string): Promise<Result<RepertoireDelta, RestoreMoveError>>;
  setDisabled(id: RepertoireId, epd: Epd, uci: Uci, disabled: boolean): Promise<Result<RepertoireMove, EditMoveError>>;
  /** Empty text deletes the note. */
  saveNote(id: RepertoireId, epd: Epd, uci: Uci, text: NoteText): Promise<Result<void, EditMoveError>>;
}

export function createMoveEditor(deps: {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly notes: NoteRepository;
  /** Reads the stored moves and inserts the new ones in one transaction, so overlapping saves do not collide. */
  readonly transactor: Transactor;
  /** Snapshots of single removed moves for Undo. */
  readonly stash: RemovedMoveStash;
  readonly undoTokens: IdGenerator;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}): MoveEditor {
  const findMove = (repertoire: Repertoire, epd: Epd, uci: Uci) => findStoredMove(deps.moves, repertoire, epd, uci);

  return {
    addLine: (id, line) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const played = yield* playable(line);
        const newMove = (move: PlayedMove) =>
          newRepertoireMove(RepertoireMoveId.parse(deps.ids.next()), repertoire, move, 'manual', deps.clock.now());
        const added = await deps.transactor.run((scope) => insertUnsaved(scope, repertoire, played, newMove));
        return Result.ok({ added: added.length, removed: 0 });
      }),
    removeMove: (id, epd, uci) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const move = yield* await findMove(repertoire, epd, uci);
        const { removed, snapshot } = await deps.transactor.run((scope) => removeWithOrphans(scope, repertoire, move));
        const undoToken = snapshot && stashForUndo(deps.stash, deps.undoTokens, snapshot);
        return Result.ok({ added: 0, removed, ...(undoToken ? { undoToken } : {}) });
      }),
    restoreMove: (id, token) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const snapshot = deps.stash.take(token);
        if (!snapshot || snapshot.move.repertoireId !== repertoire.id) {
          return Result.err(new UndoUnavailable({ message: 'Nothing to undo: the removal expired' }));
        }
        const restored = await deps.transactor.run(async (scope) => restore(scope, repertoire, snapshot));
        return restored
          ? Result.ok({ added: 1, removed: 0 })
          : Result.err(new UndoUnavailable({ message: 'Cannot undo: the line changed since the move was removed' }));
      }),
    setDisabled: (id, epd, uci, disabled) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const move = withDisabled(yield* await findMove(repertoire, epd, uci), disabled);
        await deps.moves.save(move);
        return Result.ok(move);
      }),
    saveNote: (id, epd, uci, text) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        yield* await findMove(repertoire, epd, uci);
        const note = { repertoireId: repertoire.id, epd, uci, text };
        await (text.trim() === '' ? deps.notes.delete([note]) : deps.notes.save(note));
        return Result.ok(undefined);
      }),
  };
}

function stashForUndo(stash: RemovedMoveStash, tokens: IdGenerator, snapshot: RemovedMove): string {
  const token = tokens.next();
  stash.put(token, snapshot);
  return token;
}

async function snapshotOf(scope: TransactionScope, move: RepertoireMove): Promise<RemovedMove> {
  const notes = await scope.notes.listByRepertoire(move.repertoireId);
  return {
    move,
    card: await scope.cards.findByMoveId(move.id),
    reviews: await scope.logs.listByMove(move.id),
    note: notes.find((note) => note.epd === move.epd && note.uci === move.uci),
  };
}

/** Restores the snapshot unless its move was saved again or the position it is played from is gone. */
async function restore(scope: TransactionScope, repertoire: Repertoire, snapshot: RemovedMove): Promise<boolean> {
  const { move } = snapshot;
  const stored = await scope.moves.listByRepertoire(repertoire.id);
  const saved = stored.some((candidate) => candidate.epd === move.epd && candidate.uci === move.uci);
  const reachable = move.epd === START_EPD || stored.some((candidate) => candidate.epdAfter === move.epd);
  if (saved || !reachable) return false;
  await scope.moves.insert([move]);
  if (snapshot.card) await scope.cards.save(snapshot.card);
  for (const review of snapshot.reviews) await scope.logs.insert(review);
  if (snapshot.note) await scope.notes.save(snapshot.note);
  return true;
}

function playable(line: Line) {
  const played = playLine(line);
  return played
    ? Result.ok(played)
    : Result.err(new IllegalLine({ line: line.join(','), message: `Illegal line ${line.join(' ')}` }));
}

/** Saves the plies of the line not stored yet, each once (a line may repeat a position). */
async function insertUnsaved(
  scope: TransactionScope,
  repertoire: Repertoire,
  played: readonly PlayedMove[],
  newMove: (move: PlayedMove) => RepertoireMove,
): Promise<RepertoireMove[]> {
  const stored = await scope.moves.listByRepertoire(repertoire.id);
  const known = new Set(stored.map((move) => `${move.epd}|${move.uci}`));
  const fresh = played
    .filter((move, index) => !known.has(`${move.epdBefore}|${move.uci}`) && firstAt(played, move, index))
    .map(newMove);
  await scope.moves.insert(fresh);
  return fresh;
}

function firstAt(played: readonly PlayedMove[], move: PlayedMove, index: number): boolean {
  return played.findIndex((other) => other.epdBefore === move.epdBefore && other.uci === move.uci) === index;
}

/** Deletes the move and the moves it leaves unreachable; a single removed move is snapshotted for Undo. */
async function removeWithOrphans(
  scope: TransactionScope,
  repertoire: Repertoire,
  move: RepertoireMove,
): Promise<{ removed: number; snapshot: RemovedMove | undefined }> {
  const graph = buildRepertoireGraph(repertoire.side, await scope.moves.listByRepertoire(repertoire.id));
  const doomed = withOrphans(graph, new Set([move.id]));
  const snapshot = doomed.length === 1 ? await snapshotOf(scope, move) : undefined;
  await removeMoves(scope, doomed);
  return { removed: doomed.length, snapshot };
}

async function findStoredMove(
  moves: RepertoireMoveRepository,
  repertoire: Repertoire,
  epd: Epd,
  uci: Uci,
): Promise<Result<RepertoireMove, MoveNotFound>> {
  const move = await moves.find(repertoire.id, epd, uci);
  return move ? Result.ok(move) : Result.err(new MoveNotFound({ epd, uci, message: `Move ${uci} not in repertoire` }));
}
