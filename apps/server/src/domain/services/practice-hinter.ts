import type { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import type { Epd } from '@chessbook/domain/chess/epd';
import { playLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { SessionFinished, SessionNotFound } from '../practice/errors';
import type { Hint } from '@chessbook/domain/practice/hint';
import type { RepertoireNotFound } from '../repertoire/errors';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { Result } from 'better-result';
import { expectedMove, raiseHint } from '../practice/practice-engine';
import { withState } from '../practice/practice-session';
import type { NoteRepository } from '../../infrastructure/repositories/sqlite-note-repository';
import type { PracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import { findOpenSession } from '../practice/practice-session-lookup';
import type { PracticeScopeLoader } from './practice-scope-loader';

export type HintPracticeError = SessionNotFound | SessionFinished | RepertoireNotFound;

export interface PracticeHinter {
  /**
   * Raises the prompt's hint level. Level 1: opening name of the position the expected move reaches + its note.
   * Level 2 (and later calls): also the move itself. The answer is then graded Hard (level 1) or Again (level 2).
   */
  hint(sessionId: PracticeSessionId): Promise<Result<Hint, HintPracticeError>>;
}

export function createPracticeHinter(deps: {
  readonly scopes: PracticeScopeLoader;
  readonly sessions: PracticeSessionRepository;
  readonly notes: NoteRepository;
  readonly openingBook: OpeningBook;
}): PracticeHinter {
  return {
    hint: (sessionId) =>
      Result.gen(async function* () {
        const session = yield* await findOpenSession(deps.sessions, sessionId);
        const scope = yield* await deps.scopes.load(session.state.repertoireId);
        const state = raiseHint(session.state);
        await deps.sessions.save(withState(session, state));
        const move = expectedMove(state, scope.graphs);
        const level = state.prompt?.hintLevel ?? 1;
        if (!move) return Result.ok({ level });
        return Result.ok(await hintFor(deps, move, level, state.board.line));
      }),
  };
}

async function hintFor(
  deps: { readonly notes: NoteRepository; readonly openingBook: OpeningBook },
  move: RepertoireMove,
  level: number,
  line: readonly Uci[],
): Promise<Hint> {
  const epds: Epd[] = [...(playLine([...line]) ?? []).map((played) => played.epdAfter), move.epdAfter];
  const openingName = (deps.openingBook.lookup(move.epdAfter) ?? deps.openingBook.nameAlong(epds))?.name;
  const notes = await deps.notes.listByRepertoire(move.repertoireId);
  const note = notes.find((candidate) => candidate.epd === move.epd && candidate.uci === move.uci)?.text;
  const opening = { level, openingName, note };
  return level >= 2 ? { ...opening, uci: move.uci, san: move.san } : opening;
}
