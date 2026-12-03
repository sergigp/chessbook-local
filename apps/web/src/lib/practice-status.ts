import type { Side } from '@chessbook/domain/chess/side';
import { promptText } from './practice-prompt';
import type { PracticeState } from './practice-reducer';

/**
 * How the status line reads:
 * - `correct`: the last answer was right
 * - `wrong`: the last answer was wrong, try again
 * - `prompt`: the user can play now
 * - `waiting`: the user will play once the board settles
 */
export type PracticeStatusTone = 'correct' | 'wrong' | 'prompt' | 'waiting';

export interface PracticeStatus {
  readonly tone: PracticeStatusTone;
  readonly text: string;
  /** whose move it is, while asking for one */
  readonly side?: Side;
}

/** The line above the move list: feedback on the last answer, or what to play. */
export function practiceStatus(state: PracticeState, plies: number, playable: boolean): PracticeStatus {
  if (state.phase === 'paused') return { tone: 'correct', text: 'Correct! Take a moment, then continue.' };
  if (state.phase === 'holding') return { tone: 'correct', text: 'Correct!' };
  if (state.feedback?.result === 'wrong' && state.phase === 'prompt') {
    return { tone: 'wrong', text: 'That’s not your repertoire move. Try again.' };
  }
  const side = state.board?.side ?? 'white';
  return { tone: playable ? 'prompt' : 'waiting', text: promptText(plies, side), side };
}
