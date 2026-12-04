import type { Epd } from '@chessbook/domain/chess/epd';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';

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
  return undefined;
}

/**
 * Title "Trim 1…c5?"; description "Removes 1…c5 and up to 3 moves after it, with their practice history. This cannot
 * be undone." or, with nothing after it, "Removes 1…c5 and its practice history."
 */
export function trimConfirmCopy(trim: BranchTrim): TrimCopy {
  return { title: '', description: '' };
}
