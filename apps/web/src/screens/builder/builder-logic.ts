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

/** The repertoire tree node reached by `line`, or the virtual root for the empty line; undefined off the tree. */
export function findTreeNode(
  roots: readonly TreeNode[],
  line: readonly string[],
): { children: TreeNode[] } | undefined {
  let node: { children: TreeNode[] } | undefined = { children: [...roots] };
  for (const uci of line) {
    node = node?.children.find((child) => child.uci === uci);
    if (!node) return undefined;
  }
  return node;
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
