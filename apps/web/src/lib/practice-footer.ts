import { awaitsAnswer } from './practice-panel';
import type { PracticeState } from './practice-reducer';

/**
 * The button under the practice panel:
 * - `continue`: a correct answer is paused, waiting for Continue
 * - `hint`: the user owes an answer and may ask for a hint, then the answer, then have it played
 * - `none`: nothing to press
 */
export type PracticeFooter =
  | { readonly kind: 'none' }
  | { readonly kind: 'continue' }
  | { readonly kind: 'hint'; readonly label: string; readonly loading: boolean; readonly disabled: boolean };

export function practiceFooter(state: PracticeState, playable: boolean): PracticeFooter {
  if (state.phase === 'paused') return { kind: 'continue' };
  if (!awaitsAnswer(state)) return { kind: 'none' };
  const level = state.step?.hintLevel ?? 0;
  return { kind: 'hint', label: hintButtonLabel(level), loading: state.hintPending, disabled: level >= 2 || !playable };
}

function hintButtonLabel(level: number): string {
  if (level === 0) return 'I don’t know, give me a hint';
  if (level === 1) return 'I don’t know, show me the answer';
  return 'Play the move shown';
}
