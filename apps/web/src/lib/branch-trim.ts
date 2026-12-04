import type { Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { moveLabel } from './move-notation';
import { plural } from './plural';

/** What trimming the move at `line` removes, as the confirmation and the request need it. */
export interface BranchTrim {
  /** the move to remove: the position it is played from (`epdAfterLine(parent)`) and its UCI */
  readonly move: { readonly epd: Epd; readonly uci: Uci };
  /** the line before the trimmed move: selected after "Trim", opened by "Trim and rebuild" */
  readonly parent: readonly Uci[];
  /** `1…c5` */
  readonly label: string;
  /** `c5`, for the success toast */
  readonly san: string;
  /** moves saved below it in the tree (an upper bound: transpositions may keep some) */
  readonly following: number;
}

export interface TrimCopy {
  readonly title: string;
  readonly description: string;
}

/** Undefined when `line` is empty or not a path of the tree. */
export function branchTrim(roots: readonly TreeNode[], line: readonly Uci[]): BranchTrim | undefined {
  const parent = line.slice(0, -1);
  const node = nodeAt(roots, line);
  const epd = epdAfterLine(parent);
  if (!node || !epd) return undefined;
  return {
    move: { epd, uci: node.uci },
    parent,
    label: moveLabel(parent.length, node.san),
    san: node.san,
    following: countBelow(node),
  };
}

/**
 * Title "Trim 1…c5?"; description "Removes 1…c5 and up to 3 moves after it, with their practice history. This cannot
 * be undone." or, with nothing after it, "Removes 1…c5 and its practice history."
 */
export function trimConfirmCopy(trim: BranchTrim): TrimCopy {
  return {
    title: `Trim ${trim.label}?`,
    description:
      trim.following > 0
        ? `Removes ${trim.label} and up to ${plural(trim.following, 'move')} after it, with their practice history. This cannot be undone.`
        : `Removes ${trim.label} and its practice history.`,
  };
}

/** Every node under `node`, at any depth. */
function countBelow(node: TreeNode): number {
  return node.children.reduce((sum, child) => sum + 1 + countBelow(child), 0);
}

/** The node reached by following `line` move by move from the roots; undefined for the empty line or off the tree. */
function nodeAt(roots: readonly TreeNode[], line: readonly Uci[]): TreeNode | undefined {
  return line.reduce<{ readonly node?: TreeNode | undefined; readonly children: readonly TreeNode[] } | undefined>(
    (current, uci) => {
      const node = current?.children.find((child) => child.uci === uci);
      return node && { node, children: node.children };
    },
    { children: roots },
  )?.node;
}
