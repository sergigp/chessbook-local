import { describe, expect, it } from 'vitest';
import type { San } from '@chessbook/domain/chess/san';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import {
  canPlay,
  INITIAL_PRACTICE_STATE,
  isMidSession,
  needsRevealedHint,
  practiceReducer,
  type PracticeAction,
  type PracticeState,
} from './practice-reducer';

const line = (...moves: string[]) => moves as Uci[];

const promptStep = (overrides: Partial<PracticeStep> = {}): PracticeStep => ({
  sessionId: 's1',
  status: 'prompt',
  mode: 'individual',
  side: 'white',
  line: line('e2e4', 'e7e5'),
  openingName: "King's Pawn Game",
  dueRemaining: 3,
  correct: 0,
  wrong: 0,
  hintLevel: 0,
  ...overrides,
});

const run = (state: PracticeState, ...actions: PracticeAction[]) => actions.reduce(practiceReducer, state);

const loaded = (step: PracticeStep = promptStep()) => run(INITIAL_PRACTICE_STATE, { type: 'loaded', step });

describe('practiceReducer', () => {
  it('should prompt on the loaded step', () => {
    const step = promptStep();
    expect(loaded(step)).toEqual({
      phase: 'prompt',
      step,
      board: { line: step.line, side: 'white', repertoireId: undefined, openingName: "King's Pawn Game" },
      hint: undefined,
      hintPending: false,
      rejected: undefined,
      missed: false,
      error: undefined,
    });
  });

  it('should go straight to the end screen when nothing is due', () => {
    const done = promptStep({ status: 'done', line: [] });
    expect(loaded(done).phase).toEqual('done');
  });

  it('should animate the reply when the correct answer extends the line', () => {
    const next = promptStep({
      line: line('e2e4', 'e7e5', 'g1f3', 'b8c6'),
      correct: 1,
      dueRemaining: 2,
      lastResult: 'correct',
    });
    const state = run(
      loaded(),
      { type: 'submitted', uci: 'g1f3' as Uci },
      { type: 'answered', uci: 'g1f3' as Uci, step: next, pause: 'never', key: 1 },
    );
    expect({ phase: state.phase, line: state.board?.line, feedback: state.feedback, step: state.step }).toEqual({
      phase: 'prompt',
      line: next.line,
      feedback: { result: 'correct', key: 1 },
      step: next,
    });
  });

  it('should hold the played move and then replay the end of the next card path when it jumps', () => {
    const nextCard = promptStep({
      line: line('d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7'),
      lastResult: 'correct',
      correct: 1,
    });
    const held = run(loaded(), { type: 'answered', uci: 'g1f3' as Uci, step: nextCard, pause: 'never', key: 1 });
    const advanced = run(held, { type: 'advanced' });
    const unqueued = run(advanced, { type: 'unqueued' });
    expect([
      [held.phase, held.board?.line, held.board?.queued],
      [advanced.phase, advanced.board?.line, advanced.board?.queued],
      [unqueued.phase, unqueued.board?.line, unqueued.board?.queued],
    ]).toEqual([
      ['holding', line('e2e4', 'e7e5', 'g1f3'), undefined],
      ['prompt', line('d2d4', 'd7d5'), nextCard.line],
      ['prompt', nextCard.line, undefined],
    ]);
  });

  it('should jump at once when the next card is for the other side', () => {
    const blackCard = promptStep({ side: 'black', line: line('e2e4'), repertoireId: 'black-rep' as RepertoireId });
    const state = run(
      loaded(),
      { type: 'answered', uci: 'g1f3' as Uci, step: blackCard, pause: 'never', key: 1 },
      { type: 'advanced' },
    );
    expect(state.board).toEqual({
      line: line('e2e4'),
      side: 'black',
      repertoireId: 'black-rep',
      openingName: "King's Pawn Game",
    });
  });

  it('should flash and take back a wrong move, then retry the same position', () => {
    const wrong = promptStep({ wrong: 1, lastResult: 'wrong', wrongUci: 'f1c4' });
    const state = run(
      loaded(),
      { type: 'submitted', uci: 'f1c4' as Uci },
      { type: 'answered', uci: 'f1c4' as Uci, step: wrong, pause: 'never', key: 7 },
    );
    const after = run(state, { type: 'rejectionEnded' });
    expect({
      phase: state.phase,
      line: state.board?.line,
      rejected: state.rejected,
      feedback: state.feedback,
      missed: state.missed,
      canPlayWhileRejecting: canPlay(state, false),
      canPlayAfter: canPlay(after, false),
    }).toEqual({
      phase: 'prompt',
      line: line('e2e4', 'e7e5'),
      rejected: { uci: 'f1c4', key: 7 },
      feedback: { result: 'wrong', key: 7 },
      missed: true,
      canPlayWhileRejecting: false,
      canPlayAfter: true,
    });
  });

  it('should raise hint levels and clear the hint on the next prompt', () => {
    const level1 = { level: 1, openingName: 'Italian Game', note: 'Develop the bishop' };
    const level2 = { level: 2, openingName: 'Italian Game', uci: 'f1c4' as Uci, san: 'Bc4' as San };
    const requested = run(loaded(), { type: 'hintRequested' });
    const first = run(requested, { type: 'hintReceived', hint: level1 });
    const second = run(first, { type: 'hintRequested' }, { type: 'hintReceived', hint: level2 });
    const next = run(second, {
      type: 'answered',
      uci: 'f1c4' as Uci,
      step: promptStep({ line: line('e2e4', 'e7e5', 'f1c4', 'f8c5'), lastResult: 'correct' }),
      pause: 'never',
      key: 2,
    });
    expect([
      [requested.hintPending, requested.hint],
      [first.hintPending, first.hint, first.step?.hintLevel],
      [second.hint, second.step?.hintLevel],
      [next.hint, next.missed],
    ]).toEqual([
      [true, undefined],
      [false, level1, 1],
      [level2, 2],
      [undefined, false],
    ]);
  });

  it('should ask for the revealed move again when a prompt is resumed at hint level 2', () => {
    const level2 = { level: 2, openingName: 'Italian Game', uci: 'f1c4' as Uci, san: 'Bc4' as San };
    const resumed = loaded(promptStep({ hintLevel: 2 }));
    const requested = run(resumed, { type: 'hintRequested' });
    const received = run(requested, { type: 'hintReceived', hint: level2 });
    expect([
      needsRevealedHint(resumed),
      needsRevealedHint(requested),
      needsRevealedHint(received),
      received.hint,
      received.step?.hintLevel,
      needsRevealedHint(loaded(promptStep({ hintLevel: 1 }))),
      needsRevealedHint(loaded(promptStep({ status: 'done', hintLevel: 2 }))),
    ]).toEqual([true, false, false, level2, 2, false, false]);
  });

  it('should pause after every move when pauseAfterMove is always', () => {
    const next = promptStep({ line: line('e2e4', 'e7e5', 'g1f3', 'b8c6'), lastResult: 'correct' });
    const paused = run(loaded(), { type: 'answered', uci: 'g1f3' as Uci, step: next, pause: 'always', key: 1 });
    const resumed = run(paused, { type: 'advanced' });
    expect([paused.phase, paused.board?.line, resumed.phase, resumed.board?.line]).toEqual([
      'paused',
      line('e2e4', 'e7e5', 'g1f3'),
      'prompt',
      next.line,
    ]);
  });

  it('should pause after mistakes only when the prompt was missed', () => {
    const next = promptStep({ line: line('e2e4', 'e7e5', 'g1f3', 'b8c6'), lastResult: 'correct' });
    const wrong = promptStep({ lastResult: 'wrong', wrongUci: 'a2a3', wrong: 1 });
    const clean = run(loaded(), { type: 'answered', uci: 'g1f3' as Uci, step: next, pause: 'mistakes', key: 1 });
    const missed = run(
      loaded(),
      { type: 'answered', uci: 'a2a3' as Uci, step: wrong, pause: 'mistakes', key: 1 },
      { type: 'rejectionEnded' },
      { type: 'answered', uci: 'g1f3' as Uci, step: next, pause: 'mistakes', key: 2 },
    );
    expect([clean.phase, missed.phase]).toEqual(['prompt', 'paused']);
  });

  it('should pause after mistakes when a prompt resumed after a wrong attempt is answered', () => {
    const next = promptStep({ line: line('e2e4', 'e7e5', 'g1f3', 'b8c6'), lastResult: 'correct' });
    const resumed = loaded(promptStep({ lastResult: 'wrong', wrongUci: 'a2a3', wrong: 1 }));
    const answered = run(resumed, { type: 'answered', uci: 'g1f3' as Uci, step: next, pause: 'mistakes', key: 1 });
    expect([resumed.missed, answered.phase]).toEqual([true, 'paused']);
  });

  it('should hold the last move before the end screen', () => {
    const done = promptStep({
      status: 'done',
      line: line('e2e4', 'e7e5', 'g1f3'),
      dueRemaining: 0,
      correct: 1,
      summary: { practiced: 1, correct: 1, accuracy: 1, mastery: 0.4, nextDueAt: '2026-12-02T00:00:00.000Z' },
    });
    const held = run(loaded(), { type: 'answered', uci: 'g1f3' as Uci, step: done, pause: 'never', key: 1 });
    expect([held.phase, run(held, { type: 'advanced' }).phase]).toEqual(['holding', 'done']);
  });

  it('should keep the prompt and report the error when an answer fails', () => {
    const state = run(loaded(), { type: 'submitted', uci: 'g1f3' as Uci }, { type: 'failed', message: 'Offline' });
    expect([state.phase, state.error]).toEqual(['prompt', 'Offline']);
  });

  it('should take back the move whose answer could not be saved', () => {
    const state = run(
      loaded(),
      { type: 'submitted', uci: 'g1f3' as Uci },
      { type: 'failed', message: 'Offline', takeBack: { uci: 'g1f3' as Uci, key: 7 } },
    );
    expect([state.phase, state.rejected, canPlay(state, false)]).toEqual(['prompt', { uci: 'g1f3', key: 7 }, false]);
  });

  it('should fail when the session cannot be loaded', () => {
    expect(run(INITIAL_PRACTICE_STATE, { type: 'failed', message: 'Session not found' }).phase).toEqual('failed');
  });

  it('should ask for confirmation to leave only once something was answered', () => {
    const answered = run(loaded(), {
      type: 'answered',
      uci: 'a2a3' as Uci,
      step: promptStep({ lastResult: 'wrong', wrongUci: 'a2a3', wrong: 1 }),
      pause: 'never',
      key: 1,
    });
    expect([isMidSession(loaded()), isMidSession(answered)]).toEqual([false, true]);
  });
});
