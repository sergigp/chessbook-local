import { playLine } from '@chessbook/domain/chess/position';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import { summarise } from '../practice/practice-engine';
import {
  finishPracticeSession,
  toPracticeStep,
  withState,
  type PracticeSession,
  type PracticeState,
} from '../practice/practice-session';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import type { PracticeScope } from './practice-scope-loader';

/** The step clients see, named after the deepest known opening along the board line. */
export function practiceStepOf(session: PracticeSession, openingBook: OpeningBook): PracticeStep {
  const epds = (playLine(session.state.board.line) ?? []).map((move) => move.epdAfter);
  return toPracticeStep(session, openingBook.nameAlong(epds)?.name);
}

/** Applies a new engine state; a session that just ran out of prompts is finished with its summary. */
export function settle(
  session: PracticeSession,
  state: PracticeState,
  scope: PracticeScope,
  now: Date,
): PracticeSession {
  const updated = withState(session, state);
  if (state.prompt || session.finishedAt) return updated;
  return finishPracticeSession(updated, summarise(state, scope.graphs, scope.cards, now), now);
}
