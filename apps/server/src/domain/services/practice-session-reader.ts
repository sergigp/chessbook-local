import type { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import type { SessionNotFound } from '../practice/errors';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { Result } from 'better-result';
import type { PracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';
import type { OpeningBook } from '../../infrastructure/repositories/tsv-opening-book';
import { findSession } from '../practice/practice-session-lookup';
import { practiceStepOf } from '../practice/practice-step-of';

export interface PracticeSessionReader {
  /** The session's current step (reloading the page resumes from it). */
  current(sessionId: PracticeSessionId): Promise<Result<PracticeStep, SessionNotFound>>;
}

export function createPracticeSessionReader(deps: {
  readonly sessions: PracticeSessionRepository;
  readonly openingBook: OpeningBook;
}): PracticeSessionReader {
  return {
    current: async (sessionId) =>
      (await findSession(deps.sessions, sessionId)).map((session) => practiceStepOf(session, deps.openingBook)),
  };
}
