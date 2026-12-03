import { describe, expect, it } from 'vitest';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import { awaitsAnswer, canContinue, canSwitchMode, practiceTitle, showsShortcuts } from './practice-panel';
import { INITIAL_PRACTICE_STATE, type PracticePhase, type PracticeState } from './practice-reducer';

const PHASES: readonly PracticePhase[] = ['loading', 'prompt', 'submitting', 'holding', 'paused', 'done', 'failed'];

describe('practiceTitle', () => {
  it('should read Practice only on the end screen', () => {
    expect(PHASES.map(practiceTitle)).toEqual([
      'Practicing moves',
      'Practicing moves',
      'Practicing moves',
      'Practicing moves',
      'Practicing moves',
      'Practice',
      'Practicing moves',
    ]);
  });
});

describe('awaitsAnswer', () => {
  it('should await an answer while prompting or submitting', () => {
    expect(PHASES.map((phase) => awaitsAnswer(aState({ phase })))).toEqual([
      false,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });
});

describe('canContinue', () => {
  it('should continue while a correct answer is held or paused', () => {
    expect(PHASES.map((phase) => canContinue(aState({ phase })))).toEqual([
      false,
      false,
      false,
      true,
      true,
      false,
      false,
    ]);
  });
});

describe('canSwitchMode', () => {
  it('should switch mode on the first prompt', () => {
    expect(canSwitchMode(aState({ phase: 'prompt', step: aStep() }))).toEqual(true);
  });

  it('should not switch mode if an answer was given', () => {
    expect([
      canSwitchMode(aState({ phase: 'prompt', step: aStep({ correct: 1 }) })),
      canSwitchMode(aState({ phase: 'prompt', step: aStep({ wrong: 1 }) })),
    ]).toEqual([false, false]);
  });

  it('should not switch mode outside a prompt or without a step', () => {
    expect([
      canSwitchMode(aState({ phase: 'submitting', step: aStep() })),
      canSwitchMode(aState({ phase: 'prompt' })),
    ]).toEqual([false, false]);
  });
});

describe('showsShortcuts', () => {
  it('should show shortcuts while the session runs', () => {
    expect(PHASES.map(showsShortcuts)).toEqual([true, true, true, true, true, false, false]);
  });
});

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
