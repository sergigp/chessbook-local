import { describe, expect, it } from 'vitest';
import { practiceStatus } from './practice-status';
import { INITIAL_PRACTICE_STATE, type PracticeState } from './practice-reducer';

describe('practiceStatus', () => {
  it('should praise a paused correct answer and ask to continue', () => {
    expect(practiceStatus(aState({ phase: 'paused' }), 3, false)).toEqual({
      tone: 'correct',
      text: 'Correct! Take a moment, then continue.',
    });
  });

  it('should praise a held correct answer', () => {
    expect(practiceStatus(aState({ phase: 'holding' }), 3, false)).toEqual({ tone: 'correct', text: 'Correct!' });
  });

  it('should ask to try again if the answer was wrong', () => {
    expect(practiceStatus(aState({ phase: 'prompt', feedback: { result: 'wrong', key: 1 } }), 3, true)).toEqual({
      tone: 'wrong',
      text: 'That’s not your repertoire move. Try again.',
    });
  });

  it('should ask for the move if the user can play', () => {
    expect(practiceStatus(aState({ phase: 'prompt', feedback: { result: 'correct', key: 1 } }), 2, true)).toEqual({
      tone: 'prompt',
      text: 'Play the correct move on the board.',
      side: 'white',
    });
  });

  it('should ask for the move while waiting if the user cannot play yet', () => {
    expect(practiceStatus(aState({ phase: 'submitting', feedback: { result: 'wrong', key: 1 } }), 0, false)).toEqual({
      tone: 'waiting',
      text: 'Play your first move on the board.',
      side: 'white',
    });
  });

  it('should ask for the first move from the side of the board', () => {
    expect(practiceStatus(aState({ phase: 'prompt', board: { line: [], side: 'black' } }), 1, true)).toEqual({
      tone: 'prompt',
      text: 'Play your first move on the board.',
      side: 'black',
    });
  });
});

function aState(overrides: Partial<PracticeState> = {}): PracticeState {
  return { ...INITIAL_PRACTICE_STATE, ...overrides };
}
