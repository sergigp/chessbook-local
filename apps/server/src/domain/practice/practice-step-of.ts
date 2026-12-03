import { playLine } from '@chessbook/domain/chess/position';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import { toPracticeStep, type PracticeSession } from './practice-session';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';

/** The step clients see, named after the deepest known opening along the board line. */
export function practiceStepOf(session: PracticeSession, openingBook: OpeningBook): PracticeStep {
  const epds = (playLine(session.state.board.line) ?? []).map((move) => move.epdAfter);
  return toPracticeStep(session, openingBook.nameAlong(epds)?.name);
}
