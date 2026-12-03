import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';

/** What the practice mode switcher offers: single moves, or whole lines (asked every time or once per session). */
export type PracticeModeChoice = 'individual' | 'lines';

export const PRACTICE_MODE_OPTIONS: readonly { readonly id: PracticeModeChoice; readonly label: string }[] = [
  { id: 'individual', label: 'Individual moves' },
  { id: 'lines', label: 'Complete lines' },
];

/** The switcher option a mode belongs to. */
export function practiceModeChoice(mode: PracticeMode): PracticeModeChoice {
  return mode === 'individual' ? 'individual' : 'lines';
}

/** The mode a switcher option starts: lines are asked every time until "once per session" is turned on. */
export function practiceModeFor(choice: PracticeModeChoice): PracticeMode {
  return choice === 'individual' ? 'individual' : 'lines-every-time';
}

/** The lines mode for the "Ask each move once per session" toggle. */
export function linesMode(oncePerSession: boolean): PracticeMode {
  return oncePerSession ? 'lines-once-per-session' : 'lines-every-time';
}

/** One sentence explaining how the mode plays. */
export function practiceModeHelp(mode: PracticeMode): string {
  return practiceModeChoice(mode) === 'lines'
    ? 'Play every move of a line from move one, like in a game.'
    : 'Jump straight to each due move and answer it.';
}
