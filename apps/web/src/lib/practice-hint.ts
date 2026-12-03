import type { PracticeState } from './practice-reducer';

export interface HintArrow {
  readonly from: string;
  readonly to: string;
  readonly brush: 'amber';
}

/** The arrow of a revealed answer (hint level 2), drawn only while the user can play it. */
export function hintArrows(state: PracticeState, playable: boolean): readonly HintArrow[] {
  const uci = state.hint?.uci;
  if ((state.step?.hintLevel ?? 0) < 2 || !uci || !playable) return [];
  return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), brush: 'amber' }];
}
