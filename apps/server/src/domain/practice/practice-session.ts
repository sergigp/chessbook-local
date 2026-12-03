import { PracticeSessionId } from '@chessbook/domain/practice/practice-session-id';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { Line } from '@chessbook/domain/chess/line';
import { Side } from '@chessbook/domain/chess/side';
import { AnswerResult } from '@chessbook/domain/practice/practice-result';
import { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import { SessionSummary } from '@chessbook/domain/practice/session-summary';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { z } from 'zod';

/** A card still to be answered this session. `retry` = re-queued after a mistake, asked again at the end. */
export const PendingCard = z.object({ moveId: RepertoireMoveId, repertoireId: RepertoireId, retry: z.boolean() });
export type PendingCard = z.infer<typeof PendingCard>;

/** The own move currently asked. `plan` is the whole leaf line in complete-lines modes, empty otherwise. */
export const PracticePrompt = z.object({
  moveId: RepertoireMoveId,
  wrongAttempts: z.number().int().min(0),
  hintLevel: z.number().int().min(0).max(2),
  plan: Line,
});
export type PracticePrompt = z.infer<typeof PracticePrompt>;

/** What the board shows: `line` from the start, played by the repertoire `side`. */
export const PracticeBoard = z.object({ repertoireId: RepertoireId.optional(), side: Side, line: Line });
export type PracticeBoard = z.infer<typeof PracticeBoard>;

export const PracticeState = z.object({
  mode: PracticeMode,
  /** repertoire filter; undefined = every repertoire */
  repertoireId: RepertoireId.optional(),
  board: PracticeBoard,
  /** undefined once the session is done */
  prompt: PracticePrompt.optional(),
  pending: z.array(PendingCard),
  /** cards graded at least once this session */
  gradedMoveIds: z.array(RepertoireMoveId),
  /** cards whose first answer this session was correct without help */
  cleanMoveIds: z.array(RepertoireMoveId),
  /** cards answered correctly at some point this session (auto-played in lines-once-per-session) */
  correctMoveIds: z.array(RepertoireMoveId),
  /** move ids re-queued for a retry this session, once per re-queue (capped at MAX_RETRIES per card) */
  retriedMoveIds: z.array(RepertoireMoveId).default([]),
  correct: z.number().int().min(0),
  wrong: z.number().int().min(0),
  lastResult: AnswerResult.optional(),
  wrongUci: z.string().optional(),
});
export type PracticeState = z.infer<typeof PracticeState>;

export const PracticeSession = z.object({
  id: PracticeSessionId,
  state: PracticeState,
  summary: SessionSummary.optional(),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().optional(),
});
export type PracticeSession = z.infer<typeof PracticeSession>;

export function createPracticeSession(id: PracticeSessionId, state: PracticeState, now: Date): PracticeSession {
  return { id, state, createdAt: now.toISOString() };
}

export function withState(session: PracticeSession, state: PracticeState): PracticeSession {
  return { ...session, state };
}

export function finishPracticeSession(session: PracticeSession, summary: SessionSummary, now: Date): PracticeSession {
  return { ...session, summary, finishedAt: now.toISOString() };
}

export function isFinished(session: PracticeSession): boolean {
  return session.finishedAt !== undefined;
}

export function toPracticeStep(session: PracticeSession, openingName: string | undefined): PracticeStep {
  const { state } = session;
  return {
    sessionId: session.id,
    status: state.prompt ? 'prompt' : 'done',
    mode: state.mode,
    repertoireId: state.board.repertoireId,
    side: state.board.side,
    line: state.board.line,
    openingName,
    dueRemaining: state.pending.length,
    correct: state.correct,
    wrong: state.wrong,
    lastResult: state.lastResult,
    wrongUci: state.wrongUci,
    hintLevel: state.prompt?.hintLevel ?? 0,
    summary: session.summary,
  };
}
