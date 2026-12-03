import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';

export type TreeFilter = 'all' | 'gaps' | 'due';

/** Nodes matching the filter plus their ancestors; everything for 'all'. */
export function filterTree(nodes: readonly TreeNode[], filter: TreeFilter): TreeNode[] {
  if (filter === 'all') return [...nodes];
  return nodes.flatMap((node) => {
    const children = filterTree(node.children, filter);
    return matches(node, filter) || children.length > 0 ? [{ ...node, children }] : [];
  });
}

/** Counts of gap / due nodes in the whole tree (filter chips). */
export function countTree(nodes: readonly TreeNode[]): { readonly gaps: number; readonly due: number } {
  return nodes.reduce(
    (total, node) => {
      const below = countTree(node.children);
      return {
        gaps: total.gaps + below.gaps + (node.gap ? 1 : 0),
        due: total.due + below.due + (node.due && node.mine ? 1 : 0),
      };
    },
    { gaps: 0, due: 0 },
  );
}

/** The node followed by its only child, that child's only child, … (stops before a fork or at a leaf). */
export function chainFrom(node: TreeNode): TreeNode[] {
  const chain = [node];
  let current = node;
  while (current.children.length === 1 && current.children[0]) {
    current = current.children[0];
    chain.push(current);
  }
  return chain;
}

/** Mastery bucket for the dot next to my moves. */
export function masteryLevel(
  node: Pick<TreeNode, 'mine' | 'mastery'>,
): 'none' | 'new' | 'weak' | 'learning' | 'strong' {
  if (!node.mine) return 'none';
  if (node.mastery === undefined || node.mastery === 0) return 'new';
  if (node.mastery < 0.5) return 'weak';
  return node.mastery < 0.85 ? 'learning' : 'strong';
}

function matches(node: TreeNode, filter: TreeFilter): boolean {
  return filter === 'gaps' ? node.gap : node.due && node.mine;
}
