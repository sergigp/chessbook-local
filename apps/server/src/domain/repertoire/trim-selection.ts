import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { moveKey, type RepertoireAnalysis } from './repertoire-analysis';
import { subtreeMoves, withOrphans, type RepertoireGraph } from './repertoire-graph';

/**
 * Moves "Trim unnecessary moves" removes: every subtree rooted at a move whose incidence is below threshold/2 where
 * every move is non-manual and below threshold/2 too (a transposition reached through a needed line keeps it), plus
 * the moves left unreachable afterwards. Moves without a known incidence are kept.
 */
export function selectTrimmable(
  graph: RepertoireGraph,
  analysis: RepertoireAnalysis,
  threshold: number,
): RepertoireMove[] {
  const limit = threshold / 2;
  const incidence = (move: RepertoireMove) => analysis.moveIncidence[moveKey(move.epd, move.uci)];
  const trimmable = (move: RepertoireMove) => {
    const value = incidence(move);
    return move.source !== 'manual' && value !== undefined && value < limit;
  };
  const selected = new Set(
    graph.moves
      .filter(trimmable)
      .flatMap((root) => {
        const subtree = [root, ...subtreeMoves(graph, root.epdAfter)];
        return subtree.every(trimmable) ? subtree : [];
      })
      .map((move) => move.id),
  );
  return withOrphans(graph, selected);
}
