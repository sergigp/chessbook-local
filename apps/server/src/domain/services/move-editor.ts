import { Result } from 'better-result';
import type { Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { IllegalLine, MoveNotFound, type RepertoireNotFound } from '@chessbook/domain/repertoire/errors';
import type { Repertoire } from '@chessbook/domain/repertoire/repertoire';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { withDisabled, type RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { newRepertoireMove } from '../repertoire/new-move';
import { buildRepertoireGraph, withOrphans } from '../repertoire/repertoire-graph';
import type { NoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import type { RepertoireMoveRepository } from '../../infrastructure/repositories/sqlite-repertoire-move-repository';
import type { RepertoireRepository } from '../../infrastructure/repositories/sqlite-repertoire-repository';
import type { Clock } from '../../infrastructure/shared/clock';
import type { IdGenerator } from '../../infrastructure/shared/id-generator';
import type { Transactor } from '../../infrastructure/shared/transactor';
import { findRepertoire } from './repertoire-finder';

export type AddLineError = RepertoireNotFound | IllegalLine;
export type EditMoveError = RepertoireNotFound | MoveNotFound;

export interface MoveEditor {
  /** Plays `line` from the start and saves every ply not stored yet (manual). A new own move is an alternative. */
  addLine(id: RepertoireId, line: Line): Promise<Result<RepertoireDelta, AddLineError>>;
  /** Removes the move and every move no longer reachable from the start. */
  removeMove(id: RepertoireId, epd: Epd, uci: Uci): Promise<Result<RepertoireDelta, EditMoveError>>;
  setDisabled(id: RepertoireId, epd: Epd, uci: Uci, disabled: boolean): Promise<Result<RepertoireMove, EditMoveError>>;
  /** Empty text deletes the note. */
  saveNote(id: RepertoireId, epd: Epd, uci: Uci, text: string): Promise<Result<void, EditMoveError>>;
}

export function createMoveEditor(deps: {
  readonly repertoires: RepertoireRepository;
  readonly moves: RepertoireMoveRepository;
  readonly notes: NoteRepository;
  /** Reads the stored moves and inserts the new ones in one transaction, so overlapping saves do not collide. */
  readonly transactor: Transactor;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}): MoveEditor {
  const findMove = (repertoire: Repertoire, epd: Epd, uci: Uci) => findStoredMove(deps.moves, repertoire, epd, uci);

  return {
    addLine: (id, line) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const played = yield* playable(line);
        const added = await deps.transactor.run(async (scope) => {
          const stored = await scope.moves.listByRepertoire(id);
          const known = new Set(stored.map((move) => `${move.epd}|${move.uci}`));
          const fresh = played
            .filter((move) => isNew(known, `${move.epdBefore}|${move.uci}`))
            .map((move) => newRepertoireMove(deps.ids.next(), repertoire, move, 'manual', deps.clock.now()));
          await scope.moves.insert(fresh);
          return fresh;
        });
        return Result.ok({ added: added.length, removed: 0 });
      }),
    removeMove: (id, epd, uci) =>
      Result.gen(async function* () {
        const repertoire = yield* await findRepertoire(deps.repertoires, id);
        const move = yield* await findMove(repertoire, epd, uci);
        const graph = buildRepertoireGraph(repertoire.side, await deps.moves.listByRepertoire(id));
        const removed = withOrphans(graph, new Set([move.id]));
        await deps.moves.delete(removed.map((candidate) => candidate.id));
        return Result.ok({ added: 0, removed: removed.length });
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
        await deps.notes.save({ repertoireId: repertoire.id, epd, uci, text });
        return Result.ok(undefined);
      }),
  };
}

function playable(line: Line) {
  const played = playLine(line);
  return played
    ? Result.ok(played)
    : Result.err(new IllegalLine({ line: line.join(','), message: `Illegal line ${line.join(' ')}` }));
}

/** True the first time a key is seen (a line may repeat a position). */
function isNew(seen: Set<string>, key: string): boolean {
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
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
