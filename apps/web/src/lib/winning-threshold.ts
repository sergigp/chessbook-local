import { WINNING_THRESHOLDS, WinningThreshold } from '@chessbook/domain/settings/winning-threshold';

/** The winning threshold choices for a segmented control: id `'1.5'`, label `'+1.5'`. */
export const WINNING_THRESHOLD_OPTIONS: readonly { readonly id: string; readonly label: string }[] =
  WINNING_THRESHOLDS.map((threshold) => ({ id: String(threshold), label: `+${threshold.toFixed(1)}` }));

/** The threshold an option id stands for. */
export function toWinningThreshold(id: string): WinningThreshold {
  return WinningThreshold.parse(Number(id));
}
