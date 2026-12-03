import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { sideToMove, type PlayedMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';

export const IMPORT_MAX_PLIES = 20;

/** In how many games each move was played from each position (first `IMPORT_MAX_PLIES` plies of every game). */
export type MoveTally = ReadonlyMap<Epd, ReadonlyMap<string, { readonly count: number; readonly move: PlayedMove }>>;

export interface ImportedMove {
  readonly move: PlayedMove;
  readonly mine: boolean;
}

export function tallyMoves(games: readonly (readonly PlayedMove[])[]): MoveTally {
  return games.flatMap(distinctOpeningMoves).reduce((tally, move) => {
    const moves = tally.get(move.epdBefore) ?? new Map<string, { count: number; move: PlayedMove }>();
    return tally.set(move.epdBefore, moves.set(move.uci, { count: (moves.get(move.uci)?.count ?? 0) + 1, move }));
  }, new Map<Epd, Map<string, { count: number; move: PlayedMove }>>());
}

/** The game's first `IMPORT_MAX_PLIES` plies, each move counted once even when a position repeats. */
function distinctOpeningMoves(plies: readonly PlayedMove[]): PlayedMove[] {
  const opening = plies.slice(0, IMPORT_MAX_PLIES);
  return opening.filter(
    (move, index) =>
      opening.findIndex((other) => other.epdBefore === move.epdBefore && other.uci === move.uci) === index,
  );
}

/**
 * Walks the tally from the start: at my turn my most played move (≥ minGames), at the opponent's turn every reply
 * seen ≥ minGames, up to `IMPORT_MAX_PLIES`. Moves for which `isStored` holds are walked but not returned. At my
 * turn where `hasOwnMove` holds, no new own move is chosen: only stored ones (≥ minGames) are walked.
 */
export function repertoireFromTally(
  tally: MoveTally,
  side: Side,
  minGames: number,
  isStored: (move: PlayedMove) => boolean,
  hasOwnMove: (epd: Epd) => boolean,
): ImportedMove[] {
  const visited = new Set<Epd>();
  const walk = (epd: Epd, depth: number): ImportedMove[] => {
    if (depth >= IMPORT_MAX_PLIES || visited.has(epd)) return [];
    visited.add(epd);
    const mine = sideToMove(epd) === side;
    const chosen =
      mine && hasOwnMove(epd)
        ? frequentMoves(tally, epd, minGames).filter(isStored)
        : chosenMoves(tally, epd, mine, minGames);
    return chosen.flatMap((move) => [...(isStored(move) ? [] : [{ move, mine }]), ...walk(move.epdAfter, depth + 1)]);
  };
  return walk(START_EPD, 0);
}

function chosenMoves(tally: MoveTally, epd: Epd, mine: boolean, minGames: number): PlayedMove[] {
  const frequent = frequentMoves(tally, epd, minGames);
  return mine ? frequent.slice(0, 1) : frequent;
}

/** Moves played ≥ minGames from `epd`, most played first (ties by UCI order). */
function frequentMoves(tally: MoveTally, epd: Epd, minGames: number): PlayedMove[] {
  return [...(tally.get(epd)?.values() ?? [])]
    .filter((entry) => entry.count >= minGames)
    .toSorted((a, b) => b.count - a.count || a.move.uci.localeCompare(b.move.uci))
    .map((entry) => entry.move);
}
