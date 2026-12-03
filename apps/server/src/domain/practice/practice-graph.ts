import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { cardMastery, type SrsCard } from './srs-card';

/** Opponent move probabilities (0..1) by position EPD then UCI. A missing position = unknown (uniform split). */
export type MoveProbabilities = ReadonlyMap<string, ReadonlyMap<string, number>>;

/**
 * One repertoire's enabled moves reachable from the start, with the incidence of every position along its
 * highest-incidence route (own moves split the parent's incidence evenly, opponent moves multiply it by P(move)).
 */
export interface PracticeGraph {
  readonly repertoireId: RepertoireId;
  readonly side: Side;
  readonly movesAt: ReadonlyMap<Epd, readonly RepertoireMove[]>;
  readonly incidence: ReadonlyMap<Epd, number>;
  /** fraction of the parent's incidence each move carries, by move id */
  readonly share: ReadonlyMap<string, number>;
  /** last move of the highest-incidence route to each position */
  readonly via: ReadonlyMap<Epd, RepertoireMove>;
}

const MAX_ROUTE_PLIES = 400;

export function buildPracticeGraph(
  repertoire: { readonly id: RepertoireId; readonly side: Side },
  moves: readonly RepertoireMove[],
  probabilities: MoveProbabilities,
): PracticeGraph {
  const byEpd = groupByEpd(moves.filter((move) => !move.disabled));
  const share = new Map(
    [...byEpd.values()].flat().map((move) => [move.id, moveShare(move, byEpd.get(move.epd) ?? [], probabilities)]),
  );
  const { incidence, via } = bestRoutes(byEpd, share);
  const movesAt = new Map([...byEpd].filter(([epd]) => incidence.has(epd)));
  return { repertoireId: repertoire.id, side: repertoire.side, movesAt, incidence, share, via };
}

/** Every reachable own move of the repertoire. */
export function ownMoves(graph: PracticeGraph): RepertoireMove[] {
  return [...graph.movesAt.values()].flat().filter((move) => move.mine);
}

/** Share of games reaching the position and continuing with this move. */
export function moveIncidence(graph: PracticeGraph, move: RepertoireMove): number {
  return (graph.incidence.get(move.epd) ?? 0) * (graph.share.get(move.id) ?? 0);
}

/** Highest-incidence route from the start to a position, undefined when unreachable. */
export function routeTo(graph: PracticeGraph, epd: Epd): Uci[] | undefined {
  if (!graph.incidence.has(epd)) return undefined;
  const route: Uci[] = [];
  let current = epd;
  while (current !== START_EPD && route.length < MAX_ROUTE_PLIES) {
    const move = graph.via.get(current);
    if (!move) return undefined;
    route.unshift(move.uci);
    current = move.epd;
  }
  return route;
}

export function findGraphMove(
  graphs: readonly PracticeGraph[],
  moveId: string,
): { graph: PracticeGraph; move: RepertoireMove } | undefined {
  return graphs
    .flatMap((graph) => ownMoves(graph).map((move) => ({ graph, move })))
    .find(({ move }) => move.id === moveId);
}

/** Σ incidence × retrievability / Σ incidence over every own move of the graphs (unreviewed = 0). */
export function mastery(graphs: readonly PracticeGraph[], cards: ReadonlyMap<string, SrsCard>, now: Date): number {
  const weighted = graphs.flatMap((graph) =>
    ownMoves(graph).map((move) => ({
      incidence: moveIncidence(graph, move),
      recall: cardMastery(cards.get(move.id), now),
    })),
  );
  const total = weighted.reduce((sum, { incidence }) => sum + incidence, 0);
  if (total === 0) return 0;
  return weighted.reduce((sum, { incidence, recall }) => sum + incidence * recall, 0) / total;
}

function groupByEpd(moves: readonly RepertoireMove[]): Map<Epd, RepertoireMove[]> {
  return moves.reduce((groups, move) => groups.set(move.epd, [...(groups.get(move.epd) ?? []), move]), new Map());
}

function moveShare(
  move: RepertoireMove,
  siblingsAndOthers: readonly RepertoireMove[],
  probabilities: MoveProbabilities,
) {
  const siblings = siblingsAndOthers.filter((other) => other.mine === move.mine);
  const known = probabilities.get(move.epd);
  if (move.mine || known === undefined) return 1 / siblings.length;
  return known.get(move.uci) ?? 0;
}

/** Max-product routes from the start (worklist relaxation; shares ≤ 1 so cycles never improve a route). */
function bestRoutes(byEpd: ReadonlyMap<Epd, readonly RepertoireMove[]>, share: ReadonlyMap<string, number>) {
  const incidence = new Map<Epd, number>([[START_EPD, 1]]);
  const via = new Map<Epd, RepertoireMove>();
  const queue: Epd[] = [START_EPD];
  for (let epd = queue.shift(); epd !== undefined; epd = queue.shift()) {
    const base = incidence.get(epd) ?? 0;
    for (const move of byEpd.get(epd) ?? []) {
      const value = base * (share.get(move.id) ?? 0);
      const current = incidence.get(move.epdAfter);
      if (current !== undefined && value <= current) continue;
      incidence.set(move.epdAfter, value);
      via.set(move.epdAfter, move);
      queue.push(move.epdAfter);
    }
  }
  return { incidence, via };
}
