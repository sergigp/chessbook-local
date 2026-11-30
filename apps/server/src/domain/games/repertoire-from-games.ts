import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { sideToMove, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';

export const IMPORT_MAX_PLIES = 20;

/** How often each move was played from each position (first `IMPORT_MAX_PLIES` plies of every game). */
export type MoveTally = ReadonlyMap<Epd, ReadonlyMap<string, { readonly count: number; readonly move: PlayedMove }>>;

export interface ImportedMove {
  readonly move: PlayedMove;
  readonly mine: boolean;
}

export function tallyMoves(games: readonly (readonly PlayedMove[])[]): MoveTally {
  const tally = new Map<Epd, Map<string, { count: number; move: PlayedMove }>>();
  for (const move of games.flatMap((plies) => plies.slice(0, IMPORT_MAX_PLIES))) {
    const moves = tally.get(move.epdBefore) ?? new Map<string, { count: number; move: PlayedMove }>();
    moves.set(move.uci, { count: (moves.get(move.uci)?.count ?? 0) + 1, move });
    tally.set(move.epdBefore, moves);
  }
  return tally;
}

/**
 * Walks the tally from the start: at my turn my most played move (≥ minGames), at the opponent's turn every reply
 * seen ≥ minGames, up to `IMPORT_MAX_PLIES`. Moves for which `isStored` holds are walked but not returned.
 */
export function repertoireFromTally(
  tally: MoveTally,
  side: Side,
  minGames: number,
  isStored: (move: PlayedMove) => boolean,
): ImportedMove[] {
  const visited = new Set<Epd>();
  const walk = (epd: Epd, depth: number): ImportedMove[] => {
    if (depth >= IMPORT_MAX_PLIES || visited.has(epd)) return [];
    visited.add(epd);
    const mine = sideToMove(epd) === side;
    return chosenMoves(tally, epd, mine, minGames).flatMap((move) => [
      ...(isStored(move) ? [] : [{ move, mine }]),
      ...walk(move.epdAfter, depth + 1),
    ]);
  };
  return walk(START_EPD, 0);
}

function chosenMoves(tally: MoveTally, epd: Epd, mine: boolean, minGames: number): PlayedMove[] {
  const frequent = [...(tally.get(epd)?.values() ?? [])]
    .filter((entry) => entry.count >= minGames)
    .toSorted((a, b) => b.count - a.count || a.move.uci.localeCompare(b.move.uci))
    .map((entry) => entry.move);
  return mine ? frequent.slice(0, 1) : frequent;
}
