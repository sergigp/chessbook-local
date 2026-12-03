import type { PracticePhase, PracticeState } from './practice-reducer';

/** Panel title: "Practice" on the end screen, "Practicing moves" while the session runs. */
export function practiceTitle(phase: PracticePhase): string {
  return phase === 'done' ? 'Practice' : 'Practicing moves';
}

/** The user owes an answer: the move list shows a placeholder and the hint button is offered. */
export function awaitsAnswer(state: PracticeState): boolean {
  return state.phase === 'prompt' || state.phase === 'submitting';
}

/** Space continues only while a correct answer is shown (held or paused). */
export function canContinue(state: PracticeState): boolean {
  return state.phase === 'paused' || state.phase === 'holding';
}

/** The mode can change only on the first prompt, before any answer. */
export function canSwitchMode(state: PracticeState): boolean {
  const answered = (state.step?.correct ?? 0) + (state.step?.wrong ?? 0);
  return state.phase === 'prompt' && state.step !== undefined && answered === 0;
}

/** The keyboard shortcuts bar is shown while the session runs, not on the end or failure screens. */
export function showsShortcuts(phase: PracticePhase): boolean {
  return phase !== 'done' && phase !== 'failed';
}
