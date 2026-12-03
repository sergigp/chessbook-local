import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { PauseAfterMove } from '@chessbook/domain/settings/pause-after-move';
import { playSound } from '../adapters/sounds';
import type { StartPracticeRequest } from '../api/practice';
import { useAnswerPractice, useLoadPractice, usePracticeHint } from '../queries/practice';
import {
  INITIAL_PRACTICE_STATE,
  needsRevealedHint,
  practiceReducer,
  type PracticeState,
} from '../lib/practice-reducer';

/** How long a correct move stays on the board before jumping to the next card. */
export const HOLD_MS = 650;
/** Pause on the replay base before the next card's path is animated. */
export const QUEUE_MS = 260;

export interface PracticeSessionOptions {
  /** resume this session instead of starting one */
  readonly sessionId?: string;
  readonly request: StartPracticeRequest;
  readonly pauseAfterMove: PauseAfterMove;
  /** a new session was created (store its id in the URL) */
  readonly onStarted?: (sessionId: string) => void;
}

export interface PracticeSession {
  readonly state: PracticeState;
  play(uci: Uci): void;
  requestHint(): void;
  /** Continue after a pause */
  advance(): void;
  rejectionEnded(): void;
}

/**
 * Drives one practice session: loads (or resumes) it, submits answers and hints, sequences the board feedback
 * (hold the correct move, jump, replay the next path) through `practiceReducer`.
 */
export function usePracticeSession(options: PracticeSessionOptions): PracticeSession {
  const [state, dispatch] = useReducer(practiceReducer, INITIAL_PRACTICE_STATE);
  const load = useLoadPractice().mutateAsync;
  const answer = useAnswerPractice().mutateAsync;
  const hint = usePracticeHint().mutateAsync;
  const latest = useRef(options);
  const started = useRef(false);
  const stateRef = useRef(state);
  useEffect(() => {
    latest.current = options;
    stateRef.current = state;
  });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const { sessionId, request, onStarted } = latest.current;
    load({ sessionId, request })
      .then((step) => {
        if (!sessionId) onStarted?.(step.sessionId);
        dispatch({ type: 'loaded', step });
      })
      .catch((error: unknown) => dispatch({ type: 'failed', message: messageOf(error) }));
  }, [load]);

  useEffect(() => {
    if (state.phase !== 'holding') return;
    const timer = setTimeout(() => dispatch({ type: 'advanced' }), HOLD_MS);
    return () => clearTimeout(timer);
  }, [state.phase]);

  const queued = state.board?.queued;
  useEffect(() => {
    if (!queued) return;
    const timer = setTimeout(() => dispatch({ type: 'unqueued' }), QUEUE_MS);
    return () => clearTimeout(timer);
  }, [queued]);

  const finishedOnce = useRef(false);
  useEffect(() => {
    if (state.phase !== 'done' || finishedOnce.current) return;
    finishedOnce.current = true;
    if ((state.step?.correct ?? 0) + (state.step?.wrong ?? 0) > 0) playSound('session-complete');
  }, [state.phase, state.step]);

  const play = useCallback(
    (uci: Uci) => {
      const current = stateRef.current;
      const sessionId = current.step?.sessionId;
      if (current.phase !== 'prompt' || !sessionId) return;
      dispatch({ type: 'submitted', uci });
      answer({ sessionId, uci })
        .then((step) => {
          playSound(step.lastResult === 'wrong' ? 'wrong' : 'correct');
          dispatch({ type: 'answered', uci, step, pause: latest.current.pauseAfterMove, key: Date.now() });
        })
        .catch((error: unknown) =>
          dispatch({ type: 'failed', message: messageOf(error), takeBack: { uci, key: Date.now() } }),
        );
    },
    [answer],
  );

  const fetchHint = useCallback(
    (sessionId: string) => {
      dispatch({ type: 'hintRequested' });
      hint(sessionId)
        .then((received) => dispatch({ type: 'hintReceived', hint: received }))
        .catch((error: unknown) => dispatch({ type: 'failed', message: messageOf(error) }));
    },
    [hint],
  );

  const requestHint = useCallback(() => {
    const current = stateRef.current;
    const sessionId = current.step?.sessionId;
    if (current.phase !== 'prompt' || current.hintPending || !sessionId || (current.step?.hintLevel ?? 0) >= 2) return;
    fetchHint(sessionId);
  }, [fetchHint]);

  // a resumed (or reloaded) prompt whose move was already revealed: show the move again
  const revealedSessionId = needsRevealedHint(state) ? state.step?.sessionId : undefined;
  const restoredFor = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!revealedSessionId || restoredFor.current === revealedSessionId) return;
    restoredFor.current = revealedSessionId;
    fetchHint(revealedSessionId);
  }, [revealedSessionId, fetchHint]);

  const advance = useCallback(() => dispatch({ type: 'advanced' }), []);
  const rejectionEnded = useCallback(() => dispatch({ type: 'rejectionEnded' }), []);

  return { state, play, requestHint, advance, rejectionEnded };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}
