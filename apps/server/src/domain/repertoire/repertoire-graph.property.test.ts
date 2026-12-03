import { describe, expect, it } from 'vitest';
import { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import fc from 'fast-check';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { legalUcis, playUci } from '@chessbook/domain/chess/position';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import {
  PROPERTY_RUNS,
  randomLines,
  randomSide,
  repertoireMovesOf,
  RANDOM_REPERTOIRE_ID,
} from '../../infrastructure/testing/random-repertoire';
import type { RepertoireAnalysis } from './repertoire-analysis';
import {
  buildRepertoireGraph,
  subtreeMoves,
  unreachableMoves,
  withOrphans,
  type RepertoireGraph,
} from './repertoire-graph';
import { buildRepertoireTree } from './repertoire-tree';

const NOW = new Date('2026-11-30T12:00:00.000Z');
const NO_ANALYSIS: RepertoireAnalysis = { complete: false, positions: {}, moveIncidence: {}, gaps: [] };

describe('repertoire graph properties', () => {
  it('should reach every move of a repertoire built from lines', () => {
    fc.assert(
      fc.property(randomLines(), randomSide(), (lines, side) => {
        const graph = buildRepertoireGraph(side, repertoireMovesOf(side, lines));

        expect(unreachableMoves(graph)).toEqual([]);
        expect(ids(subtreeMoves(graph, START_EPD))).toEqual(ids(graph.moves));
      }),
      PROPERTY_RUNS,
    );
  });

  it('should restore the tree when removing a move just added', () => {
    fc.assert(
      fc.property(randomLines(), randomSide(), fc.nat(), fc.nat(), (lines, side, positionPick, movePick) => {
        const graph = buildRepertoireGraph(side, repertoireMovesOf(side, lines));
        const added = newMoveAt(graph, positionPick, movePick);
        fc.pre(added !== undefined);
        const grown = buildRepertoireGraph(side, [...graph.moves, added!]);

        const removed = withOrphans(grown, new Set([added!.id]));
        const shrunk = buildRepertoireGraph(
          side,
          grown.moves.filter((move) => !removed.includes(move)),
        );

        expect(removed).toEqual([added]);
        expect(tree(shrunk)).toEqual(tree(graph));
      }),
      PROPERTY_RUNS,
    );
  });

  it('should leave no orphan and remove nothing still reachable when removing any move', () => {
    fc.assert(
      fc.property(randomLines(), randomSide(), fc.nat(), (lines, side, pick) => {
        const graph = buildRepertoireGraph(side, repertoireMovesOf(side, lines));
        const target = graph.moves[pick % graph.moves.length];
        fc.pre(target !== undefined);

        const removed = withOrphans(graph, new Set([target!.id]));
        const kept = graph.moves.filter((move) => !removed.includes(move));
        const withoutTarget = buildRepertoireGraph(
          side,
          graph.moves.filter((move) => move.id !== target!.id),
        );

        expect(removed).toContainEqual(target);
        expect(unreachableMoves(buildRepertoireGraph(side, kept))).toEqual([]);
        expect(ids(removed.filter((move) => move.id !== target!.id))).toEqual(ids(unreachableMoves(withoutTarget)));
      }),
      PROPERTY_RUNS,
    );
  });

  it('should list every stored move exactly once in the tree, merging transpositions', () => {
    fc.assert(
      fc.property(randomLines(8), randomSide(), (lines, side) => {
        const graph = buildRepertoireGraph(side, repertoireMovesOf(side, lines));

        const edges = treeEdges(tree(graph), START_EPD);

        expect(edges.toSorted()).toEqual(graph.moves.map((move) => `${move.epd}|${move.uci}`).toSorted());
      }),
      PROPERTY_RUNS,
    );
  });

  it('should expand every position at most once in the tree', () => {
    fc.assert(
      fc.property(randomLines(8), randomSide(), (lines, side) => {
        const graph = buildRepertoireGraph(side, repertoireMovesOf(side, lines));

        const expanded = expandedPositions(tree(graph));

        expect(expanded.length).toEqual(new Set(expanded).size);
      }),
      PROPERTY_RUNS,
    );
  });
});

/** A legal move not stored yet, played from a position the repertoire reaches. */
function newMoveAt(graph: RepertoireGraph, positionPick: number, movePick: number): RepertoireMove | undefined {
  const positions = [START_EPD, ...new Set(graph.moves.map((move) => move.epdAfter))];
  const epd = positions[positionPick % positions.length]!;
  const stored = new Set(graph.moves.filter((move) => move.epd === epd).map((move) => move.uci));
  const candidates = legalUcis(epd).filter((uci) => !stored.has(uci));
  const uci = candidates[movePick % Math.max(candidates.length, 1)];
  const played = uci && playUci(epd, uci);
  if (!played) return undefined;
  return {
    id: RepertoireMoveId.parse('added'),
    repertoireId: RANDOM_REPERTOIRE_ID,
    epd,
    uci: played.uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: played.side === graph.side,
    source: 'manual',
    disabled: false,
    createdAt: '2026-11-30T11:00:00.000Z',
  };
}

function tree(graph: RepertoireGraph): TreeNode[] {
  return buildRepertoireTree(graph, NO_ANALYSIS, [], NOW);
}

function treeEdges(nodes: readonly TreeNode[], from: Epd): string[] {
  return nodes.flatMap((node) => [`${from}|${node.uci}`, ...treeEdges(node.children, node.epdAfter)]);
}

function expandedPositions(nodes: readonly TreeNode[]): Epd[] {
  return nodes.flatMap((node) => [
    ...(node.children.length > 0 ? [node.epdAfter] : []),
    ...expandedPositions(node.children),
  ]);
}

function ids(moves: readonly RepertoireMove[]): string[] {
  return moves.map((move) => move.id).toSorted();
}
