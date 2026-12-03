import type { Results } from '@chessbook/domain/explorer/results';

export interface WdlPercentages {
  readonly white: number;
  readonly draws: number;
  readonly black: number;
}

/** Whole percentages summing to 100 (largest remainder); all zero without games. */
export function wdlPercentages(results: Results): WdlPercentages {
  const total = results.white + results.draws + results.black;
  if (total === 0) return { white: 0, draws: 0, black: 0 };
  const keys = ['white', 'draws', 'black'] as const;
  const exact = keys.map((key) => (results[key] / total) * 100);
  const floors = exact.map(Math.floor);
  const missing = 100 - floors.reduce((sum, value) => sum + value, 0);
  const byRemainder = keys.map((_, index) => index).toSorted((a, b) => remainder(exact, b) - remainder(exact, a));
  const bumped = floors.map((value, index) => (byRemainder.indexOf(index) < missing ? value + 1 : value));
  return { white: bumped[0] ?? 0, draws: bumped[1] ?? 0, black: bumped[2] ?? 0 };
}

function remainder(values: number[], index: number): number {
  const value = values[index] ?? 0;
  return value - Math.floor(value);
}
