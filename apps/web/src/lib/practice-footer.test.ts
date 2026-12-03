import { describe, expect, it } from 'vitest';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import { practiceFooter } from './practice-footer';
import { INITIAL_PRACTICE_STATE, type PracticeState } from './practice-reducer';

describe('practiceFooter', () => {
  it('should offer Continue if a correct answer is paused', () => {
    expect(practiceFooter(aState({ phase: 'paused' }), false)).toEqual({ kind: 'continue' });
  });

  it('should offer nothing if no answer is owed', () => {
    expect(
      (['loading', 'holding', 'done', 'failed'] as const).map((phase) => practiceFooter(aState({ phase }), true)),
    ).toEqual([{ kind: 'none' }, { kind: 'none' }, { kind: 'none' }, { kind: 'none' }]);
  });

  it('should offer a hint, then the answer, then playing it', () => {
    expect([0, 1, 2].map((hintLevel) => practiceFooter(prompting(hintLevel), true))).toEqual([
      { kind: 'hint', label: 'I don’t know, give me a hint', loading: false, disabled: false },
      { kind: 'hint', label: 'I don’t know, show me the answer', loading: false, disabled: false },
      { kind: 'hint', label: 'Play the move shown', loading: false, disabled: true },
    ]);
  });

  it('should disable the hint if the user cannot play', () => {
    expect(practiceFooter(prompting(0), false)).toEqual({
      kind: 'hint',
      label: 'I don’t know, give me a hint',
      loading: false,
      disabled: true,
    });
  });

  it('should show the hint loading while submitting if a hint is pending', () => {
    expect(practiceFooter({ ...prompting(1), phase: 'submitting', hintPending: true }, true)).toEqual({
      kind: 'hint',
      label: 'I don’t know, show me the answer',
      loading: true,
      disabled: false,
    });
  });
});

function prompting(hintLevel: number): PracticeState {
  return aState({ phase: 'prompt', step: aStep({ hintLevel }) });
}

function aState(overrides: Partial<PracticeState> = {}): PracticeState {
  return { ...INITIAL_PRACTICE_STATE, ...overrides };
}

function aStep(overrides: Partial<PracticeStep> = {}): PracticeStep {
  return {
    sessionId: 's1',
    status: 'prompt',
    mode: 'individual',
    side: 'white',
    line: [],
    dueRemaining: 3,
    correct: 0,
    wrong: 0,
    hintLevel: 0,
    ...overrides,
  };
}
