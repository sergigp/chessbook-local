import { totalGames } from '@chessbook/domain/explorer/results';
import type { ExplorerPosition } from '../explorer/explorer-position';

/** Positions with unknown explorer data this early are assumed needed. */
export const UNKNOWN_NEEDED_PLIES = 16;

/** Share of explorer games playing `uci`; undefined when the position is unknown. */
export function moveProbability(position: ExplorerPosition | undefined, uci: string): number | undefined {
  const total = position ? totalGames(position.results) : 0;
  if (!position || total === 0) return undefined;
  const move = position.moves.find((candidate) => candidate.uci === uci);
  return move ? totalGames(move.results) / total : 0;
}

/** Product of opponent move probabilities along a line; undefined when any is unknown. */
export function lineIncidence(probabilities: readonly (number | undefined)[]): number | undefined {
  return probabilities.reduce<number | undefined>(
    (incidence, probability) =>
      incidence === undefined || probability === undefined ? undefined : incidence * probability,
    1,
  );
}

/** Whether a position reached at `ply` (0-based index of the move leading to it) needs a prepared answer. */
export function isNeeded(incidence: number | undefined, ply: number, threshold: number): boolean {
  return incidence === undefined ? ply < UNKNOWN_NEEDED_PLIES : incidence >= threshold;
}
