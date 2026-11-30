import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { isDue, retrievability, type SrsCard } from '../practice/srs-card';
import { moveKey, type RepertoireAnalysis } from './repertoire-analysis';
import { movesAt, type RepertoireGraph } from './repertoire-graph';

/**
 * Stored moves as a tree rooted at the start position, children sorted by incidence. A transposed position is
 * expanded at its first occurrence only; later occurrences have no children.
 */
export function buildRepertoireTree(
  graph: RepertoireGraph,
  analysis: RepertoireAnalysis,
  cards: readonly SrsCard[],
  now: Date,
): TreeNode[] {
  const cardOf = new Map(cards.map((card) => [card.moveId, card]));
  const gaps = new Set<string>(analysis.gaps.map((gap) => gap.epd));
  const expanded = new Set<Epd>([START_EPD]);

  const childrenOf = (epd: Epd): TreeNode[] =>
    movesAt(graph, epd)
      .map((move) => ({ move, incidence: analysis.moveIncidence[moveKey(move.epd, move.uci)] }))
      .toSorted((a, b) => (b.incidence ?? -1) - (a.incidence ?? -1))
      .map(({ move, incidence }) => toNode(move, incidence));

  const toNode = (move: RepertoireMove, incidence: number | undefined): TreeNode => {
    const card = cardOf.get(move.id);
    const own = move.mine && !move.disabled;
    const expand = !expanded.has(move.epdAfter);
    expanded.add(move.epdAfter);
    return {
      uci: move.uci,
      san: move.san,
      epdAfter: move.epdAfter,
      mine: move.mine,
      disabled: move.disabled,
      incidence,
      mastery: move.mine ? retrievability(card, now) : undefined,
      due: own && isDue(card, now),
      gap: gaps.has(move.epdAfter),
      children: expand ? childrenOf(move.epdAfter) : [],
    };
  };

  return childrenOf(START_EPD);
}
