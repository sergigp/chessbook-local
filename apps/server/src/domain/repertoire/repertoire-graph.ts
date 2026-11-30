import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { sideToMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';

/** Stored moves of one repertoire indexed by the position they are played from. */
export interface RepertoireGraph {
  readonly side: Side;
  readonly moves: readonly RepertoireMove[];
  readonly movesAt: ReadonlyMap<Epd, readonly RepertoireMove[]>;
}

export function buildRepertoireGraph(side: Side, moves: readonly RepertoireMove[]): RepertoireGraph {
  const movesAt = new Map<Epd, RepertoireMove[]>();
  moves.forEach((move) => movesAt.set(move.epd, [...(movesAt.get(move.epd) ?? []), move]));
  return { side, moves, movesAt };
}

export function movesAt(graph: RepertoireGraph, epd: Epd): readonly RepertoireMove[] {
  return graph.movesAt.get(epd) ?? [];
}

/** Own moves that count: disabled own moves are treated as absent. */
export function enabledOwnMoves(graph: RepertoireGraph, epd: Epd): readonly RepertoireMove[] {
  return movesAt(graph, epd).filter((move) => move.mine && !move.disabled);
}

export function isOwnTurn(graph: RepertoireGraph, epd: Epd): boolean {
  return sideToMove(epd) === graph.side;
}

/** Moves whose position can no longer be reached from the start through stored moves (disabled ones included). */
export function unreachableMoves(graph: RepertoireGraph): RepertoireMove[] {
  const reached = reachablePositions(graph, START_EPD);
  return graph.moves.filter((move) => !reached.has(move.epd));
}

/** The moves to delete when removing `removed`: those plus every move left unreachable from the start. */
export function withOrphans(graph: RepertoireGraph, removed: ReadonlySet<string>): RepertoireMove[] {
  const kept = buildRepertoireGraph(
    graph.side,
    graph.moves.filter((move) => !removed.has(move.id)),
  );
  const orphans = new Set(unreachableMoves(kept).map((move) => move.id));
  return graph.moves.filter((move) => removed.has(move.id) || orphans.has(move.id));
}

/** Every stored move reachable from `epd` (the moves played at `epd` included). */
export function subtreeMoves(graph: RepertoireGraph, epd: Epd): RepertoireMove[] {
  const reached = reachablePositions(graph, epd);
  return graph.moves.filter((move) => reached.has(move.epd));
}

function reachablePositions(graph: RepertoireGraph, from: Epd): Set<Epd> {
  const reached = new Set<Epd>([from]);
  const queue: Epd[] = [from];
  for (let epd = queue.shift(); epd !== undefined; epd = queue.shift()) {
    for (const move of movesAt(graph, epd)) {
      if (reached.has(move.epdAfter)) continue;
      reached.add(move.epdAfter);
      queue.push(move.epdAfter);
    }
  }
  return reached;
}
