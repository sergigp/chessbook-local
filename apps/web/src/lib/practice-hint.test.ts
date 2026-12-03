import { describe, expect, it } from 'vitest';
import { Uci } from '@chessbook/domain/chess/uci';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import { hintArrows } from './practice-hint';
import { INITIAL_PRACTICE_STATE, type PracticeState } from './practice-reducer';

describe('hintArrows', () => {
  it('should draw the revealed answer', () => {
    expect(hintArrows(revealed(), true)).toEqual([{ from: 'g1', to: 'f3', brush: 'amber' }]);
  });

  it('should draw nothing if the answer is not revealed', () => {
    expect(hintArrows({ ...revealed(), step: aStep({ hintLevel: 1 }) }, true)).toEqual([]);
  });

  it('should draw nothing if the hint has no move', () => {
    expect(hintArrows({ ...revealed(), hint: { level: 2 } }, true)).toEqual([]);
  });

  it('should draw nothing if the user cannot play', () => {
    expect(hintArrows(revealed(), false)).toEqual([]);
  });
});

function revealed(): PracticeState {
  return {
    ...INITIAL_PRACTICE_STATE,
    phase: 'prompt',
    step: aStep({ hintLevel: 2 }),
    hint: { level: 2, uci: Uci.parse('g1f3') },
  };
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
