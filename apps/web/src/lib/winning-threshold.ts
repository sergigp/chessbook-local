import type { WinningThreshold } from '@chessbook/domain/settings/winning-threshold';

export const WINNING_THRESHOLD_OPTIONS: readonly { readonly id: string; readonly label: string }[] = [];

export function toWinningThreshold(id: string): WinningThreshold {
  return 1.5;
}
