import type { Epd } from '@chessbook/domain/chess/epd';
import type { PlayedMove } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { GameOutcome } from './game-outcome';

/** A game reduced to the repertoire moves it followed. */
export interface PerformanceEntry {
  readonly side: Side;
  readonly start: Epd;
  /** plies played inside the repertoire */
  readonly followed: readonly PlayedMove[];
  readonly outcome: GameOutcome;
}

/** Games assigned to the deepest repertoire position they share with enough other games. */
export interface PerformanceGroup {
  readonly side: Side;
  readonly epd: Epd;
  /** moves leading to `epd` (from the newest game) */
  readonly line: readonly PlayedMove[];
  readonly games: number;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
}

interface PositionNode {
  readonly side: Side;
  readonly epd: Epd;
  readonly depth: number;
  readonly line: readonly PlayedMove[];
  readonly entries: readonly number[];
}

/**
 * Deepest positions first, a position takes every game through it not yet taken by a deeper one as soon as it has
 * at least `minGames` of them. Groups are sorted by games desc.
 */
export function groupPerformance(entries: readonly PerformanceEntry[], minGames: number): PerformanceGroup[] {
  const nodes = [...positionNodes(entries).values()].toSorted((a, b) => b.depth - a.depth);
  const { groups } = nodes.reduce<{ taken: ReadonlySet<number>; groups: readonly PerformanceGroup[] }>(
    ({ taken, groups }, node) => {
      const free = node.entries.filter((index) => !taken.has(index));
      if (free.length < minGames) return { taken, groups };
      const games = free.map((index) => entries[index]).filter((entry) => entry !== undefined);
      return { taken: new Set([...taken, ...free]), groups: [...groups, toGroup(node, games)] };
    },
    { taken: new Set(), groups: [] },
  );
  return groups.toSorted((a, b) => b.games - a.games || b.line.length - a.line.length);
}

function positionNodes(entries: readonly PerformanceEntry[]): Map<string, PositionNode> {
  return entries.reduce((nodes, entry, index) => {
    const positions = [entry.start, ...entry.followed.map((move) => move.epdAfter)];
    return positions.reduce((visited, epd, depth) => {
      const key = `${entry.side}|${epd}`;
      const node = visited.get(key);
      if (node?.entries.at(-1) === index) return visited;
      const updated = node
        ? { ...node, depth: Math.max(node.depth, depth), entries: [...node.entries, index] }
        : { side: entry.side, epd, depth, line: entry.followed.slice(0, depth), entries: [index] };
      return visited.set(key, updated);
    }, nodes);
  }, new Map<string, PositionNode>());
}

function toGroup(node: PositionNode, entries: readonly PerformanceEntry[]): PerformanceGroup {
  const count = (outcome: GameOutcome) => entries.filter((entry) => entry.outcome === outcome).length;
  return {
    side: node.side,
    epd: node.epd,
    line: node.line,
    games: entries.length,
    wins: count('win'),
    draws: count('draw'),
    losses: count('loss'),
  };
}
