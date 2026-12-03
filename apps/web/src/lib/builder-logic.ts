import type { Uci } from '@chessbook/domain/chess/uci';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';

/** Candidate rows shown before "Show more". */
export const VISIBLE_CANDIDATES = 6;

/** How an opponent reply stands in the repertoire. */
export type ReplyStatus = 'prepared' | 'gap' | 'rare';

interface ReplyCandidate {
  readonly uci: Uci;
  readonly moveProbability: number;
}

/**
 * The repertoire tree node reached by `line`, or the virtual root for the empty line; undefined off the tree. The tree
 * expands a transposed position at its first occurrence only, so a later occurrence takes the children of the expanded
 * one.
 */
export function findTreeNode(
  roots: readonly TreeNode[],
  line: readonly string[],
): { children: TreeNode[] } | undefined {
  const expanded = expandedNodes(roots);
  let node: { children: TreeNode[] } | undefined = { children: [...roots] };
  for (const uci of line) {
    const child: TreeNode | undefined = node?.children.find((candidate) => candidate.uci === uci);
    if (!child) return undefined;
    node = child.children.length > 0 ? child : (expanded.get(child.epdAfter) ?? child);
  }
  return node;
}

/** The first node with children for every position in the tree. */
function expandedNodes(roots: readonly TreeNode[]): Map<string, TreeNode> {
  const byEpd = new Map<string, TreeNode>();
  const visit = (node: TreeNode) => {
    if (node.children.length > 0 && !byEpd.has(node.epdAfter)) byEpd.set(node.epdAfter, node);
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  return byEpd;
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
 * Prepared when answered; a gap when reaching it is likely enough to need an answer (or unknown); rare otherwise.
 */
export function replyStatus(
  candidate: ReplyCandidate,
  answered: ReadonlySet<string>,
  incidence: number | undefined,
  threshold: number | undefined,
): ReplyStatus {
  if (answered.has(candidate.uci)) return 'prepared';
  if (incidence === undefined || threshold === undefined) return 'gap';
  return incidence * candidate.moveProbability >= threshold ? 'gap' : 'rare';
}

/**
 * The opponent reply to auto-play after one of my moves: the most likely reply still needing an answer, else the most
 * likely reply. Candidates are sorted by probability. Undefined when no reply is known.
 */
export function chooseAutoReply(
  candidates: readonly ReplyCandidate[],
  answered: ReadonlySet<string>,
  incidence: number | undefined,
  threshold: number | undefined,
): Uci | undefined {
  const needed = candidates.find((candidate) => replyStatus(candidate, answered, incidence, threshold) === 'gap');
  return (needed ?? candidates[0])?.uci;
}

/**
 * The candidate's opening name without the family the position already shows ("Sicilian Defense: Alapin Variation"
 * → "Alapin Variation" inside the Sicilian); undefined when it is the same opening.
 */
export function candidateOpeningLabel(name: string | undefined, current: string | undefined): string | undefined {
  if (!name || name === current) return undefined;
  const family = current?.split(':')[0];
  return family && name.startsWith(`${family}: `) ? name.slice(family.length + 2) : name;
}

/** First `limit` rows unless expanded; how many are hidden. */
export function visibleRows<T>(rows: readonly T[], expanded: boolean, limit: number = VISIBLE_CANDIDATES) {
  const shown = expanded ? rows : rows.slice(0, limit);
  return { shown, hidden: rows.length - shown.length };
}

/**
 * The line shown in the move list: the current line, plus the moves after it the user stepped back from.
 * Keeps `trail` while `line` is a prefix of it, otherwise the line itself becomes the trail.
 */
export function nextTrail<T>(trail: readonly T[], line: readonly T[]): readonly T[] {
  const isPrefix = line.length <= trail.length && line.every((move, index) => trail[index] === move);
  return isPrefix ? trail : line;
}

/** What replacing a saved move throws away: its main continuation (SANs from the move) and how many own moves go. */
export interface ReplacedLine {
  readonly sans: readonly string[];
  readonly ownMoves: number;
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
  const sans: string[] = [];
  for (let node: TreeNode | undefined = start; node; node = node.children[0]) sans.push(node.san);
  const countOwn = (node: TreeNode): number =>
    (node.mine ? 1 : 0) + node.children.reduce((sum, child) => sum + countOwn(child), 0);
  return { sans, ownMoves: countOwn(start) };
}

/** SANs numbered from `startPly`: `3.Bf4 e6 4.e3`, or `3…e6 4.e3` when it starts on Black's move. */
export function formatSansFrom(startPly: number, sans: readonly string[]): string {
  return sans
    .map((san, index) => {
      const ply = startPly + index;
      const number = Math.floor(ply / 2) + 1;
      if (ply % 2 === 0) return `${number}.${san}`;
      return index === 0 ? `${number}…${san}` : san;
    })
    .join(' ');
}

/** How replacing a saved own move ended. */
export type ReplaceOutcome =
  | { readonly kind: 'replaced' }
  | { readonly kind: 'save-failed'; readonly error: Error }
  | { readonly kind: 'remove-failed'; readonly error: Error };

/**
 * Replaces a saved own move: saves the new move first and removes the old one only once the save succeeded, so a
 * failed save never leaves the position without the old move and its continuation.
 */
export async function replaceMove(steps: {
  readonly save: () => Promise<unknown>;
  readonly remove: () => Promise<unknown>;
}): Promise<ReplaceOutcome> {
  try {
    await steps.save();
  } catch (error) {
    return { kind: 'save-failed', error: asError(error) };
  }
  try {
    await steps.remove();
  } catch (error) {
    return { kind: 'remove-failed', error: asError(error) };
  }
  return { kind: 'replaced' };
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
