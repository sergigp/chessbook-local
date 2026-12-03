import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Hint } from '@chessbook/domain/practice/hint';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import type { PauseAfterMove } from '@chessbook/domain/settings/pause-after-move';

/**
 * Where the session UI is:
 * - `loading`: waiting for the first step
 * - `prompt`: the user must play a move
 * - `submitting`: an answer is on its way to the server (the dropped piece stays on the board)
 * - `holding`: a correct answer is shown for a beat before jumping to the next card (or the end screen)
 * - `paused`: like holding, but waits for Continue (pause-after-move setting)
 * - `done`: end screen
 * - `failed`: the session could not be loaded
 */
export type PracticePhase = 'loading' | 'prompt' | 'submitting' | 'holding' | 'paused' | 'done' | 'failed';

/** The position shown on the board. Separate from the latest server step while a correct answer is held. */
export interface PracticeBoard {
  readonly line: readonly Uci[];
  /** line to animate to once `line` has been shown (the next card's path is replayed from here) */
  readonly queued?: readonly Uci[];
  readonly side: Side;
  readonly repertoireId?: string;
  readonly openingName?: string;
}

export interface PracticeFeedback {
  readonly result: 'correct' | 'wrong';
  /** changes on every answer so the flash replays */
  readonly key: number;
}

export interface PracticeState {
  readonly phase: PracticePhase;
  /** the latest server step: counters, status, summary */
  readonly step?: PracticeStep;
  readonly board?: PracticeBoard;
  readonly hint?: Hint;
  readonly hintPending: boolean;
  /** a wrong move to flash and take back */
  readonly rejected?: { readonly uci: string; readonly key: number };
  readonly feedback?: PracticeFeedback;
  /** the user missed (or asked a hint for) the current prompt: drives pause-after-mistakes */
  readonly missed: boolean;
  readonly error?: string;
}

export type PracticeAction =
  | { readonly type: 'loaded'; readonly step: PracticeStep }
  | { readonly type: 'submitted'; readonly uci: Uci }
  | {
      readonly type: 'answered';
      readonly uci: Uci;
      readonly step: PracticeStep;
      readonly pause: PauseAfterMove;
      readonly key: number;
    }
  | { readonly type: 'advanced' }
  | { readonly type: 'unqueued' }
  | { readonly type: 'hintRequested' }
  | { readonly type: 'hintReceived'; readonly hint: Hint }
  | { readonly type: 'rejectionEnded' }
  | {
      readonly type: 'failed';
      readonly message: string;
      /** the answer that could not be saved: taken back on the board so the user can play again */
      readonly takeBack?: { readonly uci: Uci; readonly key: number };
    };

/** How many moves of a new card's path are replayed when jumping to it. */
export const REPLAYED_PLIES = 6;

export const INITIAL_PRACTICE_STATE: PracticeState = { phase: 'loading', hintPending: false, missed: false };

/** Pure state machine of a practice session (see `PracticePhase`). */
export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  switch (action.type) {
    case 'loaded':
      return { ...fresh(state, action.step), board: boardOf(action.step), missed: wasMissed(action.step) };
    case 'submitted':
      return state.phase === 'prompt' ? { ...state, phase: 'submitting' } : state;
    case 'answered':
      return answered(state, action);
    case 'advanced':
      return advanced(state);
    case 'unqueued':
      return state.board?.queued
        ? { ...state, board: { ...state.board, line: state.board.queued, queued: undefined } }
        : state;
    case 'hintRequested':
      return { ...state, hintPending: true, missed: true };
    case 'hintReceived':
      return {
        ...state,
        hintPending: false,
        hint: action.hint,
        step: state.step && { ...state.step, hintLevel: action.hint.level },
      };
    case 'rejectionEnded':
      return { ...state, rejected: undefined };
    case 'failed':
      return {
        ...state,
        phase: state.step ? 'prompt' : 'failed',
        hintPending: false,
        error: action.message,
        rejected: action.takeBack ?? state.rejected,
      };
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

/** True when the board should accept a move for the user. */
export function canPlay(state: PracticeState, animating: boolean): boolean {
  return state.phase === 'prompt' && !animating && !state.rejected && !state.board?.queued;
}

/**
 * True when the prompt's move was revealed (hint level 2, e.g. before a reload) but the hint itself is not loaded:
 * it must be fetched again. A hint request at level 2 does not raise the level any further.
 */
export function needsRevealedHint(state: PracticeState): boolean {
  return state.phase === 'prompt' && (state.step?.hintLevel ?? 0) >= 2 && !state.hint && !state.hintPending;
}

/** True once the user has answered at least once (leaving asks for confirmation). */
export function isMidSession(state: PracticeState): boolean {
  return (
    state.phase !== 'done' && state.phase !== 'failed' && (state.step?.correct ?? 0) + (state.step?.wrong ?? 0) > 0
  );
}

function answered(state: PracticeState, action: Extract<PracticeAction, { type: 'answered' }>): PracticeState {
  const { step, uci } = action;
  if (step.lastResult === 'wrong') {
    return {
      ...state,
      phase: 'prompt',
      step,
      rejected: { uci: step.wrongUci ?? uci, key: action.key },
      feedback: { result: 'wrong', key: action.key },
      missed: true,
      error: undefined,
    };
  }
  const played = [...(state.board?.line ?? []), uci];
  const feedback: PracticeFeedback = { result: 'correct', key: action.key };
  const pause = action.pause === 'always' || (action.pause === 'mistakes' && state.missed);
  const held: PracticeState = {
    ...state,
    step,
    feedback,
    rejected: undefined,
    error: undefined,
    board: state.board && { ...state.board, line: played },
  };
  if (pause) return { ...held, phase: 'paused' };
  if (step.status === 'prompt' && extendsLine(step.line, played))
    return { ...fresh(state, step), feedback, board: boardOf(step) };
  return { ...held, phase: 'holding' };
}

function advanced(state: PracticeState): PracticeState {
  const { step, board } = state;
  if (!step || (state.phase !== 'holding' && state.phase !== 'paused')) return state;
  const next = boardOf(step);
  const shown = board?.line ?? [];
  if (step.status === 'done' || extendsLine(step.line, shown) || board?.side !== step.side) {
    return { ...fresh(state, step), feedback: state.feedback, board: next };
  }
  const base = replayBase(shown, step.line);
  return {
    ...fresh(state, step),
    feedback: state.feedback,
    board: base.length === step.line.length ? next : { ...next, line: base, queued: step.line },
  };
}

/** State for a new prompt (or the end screen): hint and miss flags cleared. */
function fresh(state: PracticeState, step: PracticeStep): PracticeState {
  return {
    ...state,
    phase: step.status === 'done' ? 'done' : 'prompt',
    step,
    hint: undefined,
    hintPending: false,
    rejected: undefined,
    missed: false,
    error: undefined,
  };
}

/**
 * Whether a loaded (e.g. resumed) prompt was already missed. The server keeps `lastResult: wrong` until the prompt is
 * answered correctly, so a wrong last answer means the current prompt had a wrong attempt.
 */
function wasMissed(step: PracticeStep): boolean {
  return step.status === 'prompt' && (step.hintLevel > 0 || step.lastResult === 'wrong');
}

function boardOf(step: PracticeStep): PracticeBoard {
  return { line: step.line, side: step.side, repertoireId: step.repertoireId, openingName: step.openingName };
}

/** Where to start replaying the next card's path: the shared prefix, but at most `REPLAYED_PLIES` from the end. */
function replayBase(shown: readonly Uci[], target: readonly Uci[]): readonly Uci[] {
  const shared = commonPrefixLength(shown, target);
  return target.slice(0, Math.max(shared, target.length - REPLAYED_PLIES));
}

function extendsLine(line: readonly Uci[], prefix: readonly Uci[]): boolean {
  return line.length >= prefix.length && commonPrefixLength(line, prefix) === prefix.length;
}

function commonPrefixLength(a: readonly Uci[], b: readonly Uci[]): number {
  const length = Math.min(a.length, b.length);
  const index = Array.from({ length }, (_, i) => i).find((i) => a[i] !== b[i]);
  return index ?? length;
}
