import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';

/** What replacing a saved move throws away: its main continuation (SANs from the move) and how many own moves go. */
export interface ReplacedLine {
  readonly sans: readonly string[];
  readonly ownMoves: number;
}

/**
 * The repertoire tree node reached by `line`, or the virtual root for the empty line; undefined off the tree. The tree
 * expands a transposed position at its first occurrence only, so a later occurrence takes the children of the expanded
 * one.
 */
export function findTreeNode(
  roots: readonly TreeNode[],
  line: readonly string[],
): { readonly children: readonly TreeNode[] } | undefined {
  const expanded = expandedNodes(roots);
  return line.reduce<{ readonly children: readonly TreeNode[] } | undefined>(
    (node, uci) => {
      const child = node?.children.find((candidate) => candidate.uci === uci);
      if (!child) return undefined;
      return child.children.length > 0 ? child : (expanded.get(child.epdAfter) ?? child);
    },
    { children: roots },
  );
}

/** Opponent replies at `line` that already have an enabled own answer saved after them. */
export function answeredReplies(roots: readonly TreeNode[], line: readonly string[]): Set<string> {
  const node = findTreeNode(roots, line);
  return new Set(
    (node?.children ?? [])
      .filter((reply) => reply.children.some((answer) => answer.mine && !answer.disabled))
      .map((reply) => reply.uci),
  );
}

/**
 * The saved line starting with `uci` at the position reached by `line`: the main continuation (first child at every
 * step) and the count of own moves in the whole subtree, the move itself included. Undefined off the tree.
 */
export function replacedLine(
  roots: readonly TreeNode[],
  line: readonly string[],
  uci: string,
): ReplacedLine | undefined {
  const start = findTreeNode(roots, line)?.children.find((child) => child.uci === uci);
  if (!start) return undefined;
  return { sans: mainLine(start).map((node) => node.san), ownMoves: countOwnMoves(start) };
}

/** The first node with children for every position in the tree. */
function expandedNodes(roots: readonly TreeNode[]): Map<string, TreeNode> {
  const nodes = roots.flatMap(allNodes).filter((node) => node.children.length > 0);
  return new Map(nodes.toReversed().map((node) => [node.epdAfter, node]));
}

/** `node` and every node under it, depth first. */
function allNodes(node: TreeNode): TreeNode[] {
  return [node, ...node.children.flatMap(allNodes)];
}

function mainLine(node: TreeNode): TreeNode[] {
  const next = node.children[0];
  return next ? [node, ...mainLine(next)] : [node];
}

function countOwnMoves(node: TreeNode): number {
  return (node.mine ? 1 : 0) + node.children.reduce((sum, child) => sum + countOwnMoves(child), 0);
}
