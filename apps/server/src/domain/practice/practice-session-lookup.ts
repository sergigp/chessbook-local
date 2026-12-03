import type { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import { SessionFinished, SessionNotFound } from './errors';
import { Result } from 'better-result';
import { isFinished, type PracticeSession } from './practice-session';
import type { PracticeSessionRepository } from '../../infrastructure/repositories/sqlite-practice-session-repository';

export async function findSession(
  sessions: PracticeSessionRepository,
  id: PracticeSessionId,
): Promise<Result<PracticeSession, SessionNotFound>> {
  const session = await sessions.findById(id);
  if (!session) return Result.err(new SessionNotFound({ id, message: `Practice session ${id} not found` }));
  return Result.ok(session);
}

/** A session still asking moves. */
export async function findOpenSession(
  sessions: PracticeSessionRepository,
  id: PracticeSessionId,
): Promise<Result<PracticeSession, SessionNotFound | SessionFinished>> {
  const found = await findSession(sessions, id);
  if (found.isErr()) return found;
  if (isFinished(found.value)) {
    return Result.err(new SessionFinished({ id, message: `Practice session ${id} is finished` }));
  }
  return found;
}
