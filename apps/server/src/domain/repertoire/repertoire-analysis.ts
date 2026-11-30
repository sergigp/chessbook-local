import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playUci } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import { totalGames } from '@chessbook/domain/explorer/results';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { enabledOwnMoves, isOwnTurn, movesAt, type RepertoireGraph } from './repertoire-graph';

/** Explorer answers known so far: a missing key is not looked up yet, `undefined` means unavailable. */
export type ExplorerSnapshot = ReadonlyMap<Epd, ExplorerPosition | undefined>;

export interface PositionIncidence {
  /** probability of reaching the position, summed over every path */
  readonly incidence: number;
  /** highest-incidence path reaching it */
  readonly line: Line;
}

export interface GapCandidate {
  readonly epd: Epd;
  readonly line: Line;
  readonly incidence: number;
}

/** Incidence, gaps and coverage of a repertoire against band explorer data (PLAN §5.2). JSON-serialisable. */
export interface RepertoireAnalysis {
  /** every opponent-turn position reached had explorer data */
  readonly complete: boolean;
  /** 0..1, undefined when incomplete */
  readonly coverage?: number | undefined;
  readonly positions: Readonly<Record<string, PositionIncidence>>;
  /** incidence of each walked edge, keyed by `moveKey` */
  readonly moveIncidence: Readonly<Record<string, number>>;
  /** biggest first */
  readonly gaps: readonly GapCandidate[];
}

export interface AnalysisResult {
  readonly analysis: RepertoireAnalysis;
  /** opponent-turn positions reached whose explorer data was not in the snapshot */
  readonly missing: readonly Epd[];
}

export interface ReplyProbability {
  readonly uci: Uci;
  readonly epdAfter: Epd;
  readonly probability: number;
}

const MAX_PLIES = 120;

export function moveKey(epd: Epd, uci: Uci): string {
  return `${epd}|${uci}`;
}

/** P(m) for every explorer move at an opponent-turn position (games of m / total games). */
export function replyProbabilities(epd: Epd, position: ExplorerPosition): ReplyProbability[] {
  const total = totalGames(position.results);
  if (total === 0) return [];
  return position.moves.flatMap((move) => {
    const played = playUci(epd, move.uci);
    return played
      ? [{ uci: played.uci, epdAfter: played.epdAfter, probability: totalGames(move.results) / total }]
      : [];
  });
}

/**
 * Walks the repertoire from the start. Own move: child incidence = parent split evenly among enabled alternatives.
 * Opponent move m: child incidence = parent × P(m). A position is needed when the incidence of the path reaching it
 * is ≥ threshold; a needed own-turn position without an enabled own move is a gap.
 * cov(own) = mean cov(child); cov(gap) = 0; cov(opp) = Σ P(m)·(needed(child) ? cov(child) : 1) + P(unlisted).
 */
export function analyseRepertoire(
  graph: RepertoireGraph,
  threshold: number,
  explorer: ExplorerSnapshot,
): AnalysisResult {
  const walk = createWalk(graph, threshold, explorer);
  const coverage = walk.visit(START_EPD, 1, [], 0);
  const complete = walk.missing.size === 0 && !walk.unavailable;
  const analysis: RepertoireAnalysis = {
    complete,
    coverage: complete ? clamp(coverage) : undefined,
    positions: Object.fromEntries(
      [...walk.positions].map(([epd, { incidence, line }]) => [epd, { incidence: Math.min(1, incidence), line }]),
    ),
    moveIncidence: Object.fromEntries(walk.moveIncidence),
    gaps: [...walk.gaps]
      .map((epd) => toGapCandidate(epd, walk.positions.get(epd)))
      .toSorted((a, b) => b.incidence - a.incidence || a.line.length - b.line.length),
  };
  return { analysis, missing: [...walk.missing] };
}

interface PathIncidence extends PositionIncidence {
  readonly bestPath: number;
}

function createWalk(graph: RepertoireGraph, threshold: number, explorer: ExplorerSnapshot) {
  const positions = new Map<string, PathIncidence>();
  const moveIncidence = new Map<string, number>();
  const gaps = new Set<Epd>();
  const missing = new Set<Epd>();
  const replies = new Map<Epd, ReplyProbability[]>();
  const state = { unavailable: false };

  const record = (epd: Epd, incidence: number, line: Line) => {
    const current = positions.get(epd);
    const better = !current || incidence > current.bestPath;
    positions.set(epd, {
      incidence: (current?.incidence ?? 0) + incidence,
      line: better ? line : current.line,
      bestPath: better ? incidence : current.bestPath,
    });
  };
  const addEdge = (epd: Epd, uci: Uci, incidence: number) => {
    const key = moveKey(epd, uci);
    moveIncidence.set(key, (moveIncidence.get(key) ?? 0) + incidence);
  };
  const repliesAt = (epd: Epd, position: ExplorerPosition) => {
    const cached = replies.get(epd) ?? replyProbabilities(epd, position);
    replies.set(epd, cached);
    return cached;
  };

  const visitOwn = (epd: Epd, incidence: number, line: Line, ply: number): number => {
    const own = enabledOwnMoves(graph, epd);
    if (own.length === 0) {
      if (incidence >= threshold) gaps.add(epd);
      return 0;
    }
    const share = incidence / own.length;
    const covered = own.map((move) => {
      addEdge(epd, move.uci, share);
      return visit(move.epdAfter, share, [...line, move.uci], ply + 1);
    });
    return covered.reduce((sum, value) => sum + value, 0) / own.length;
  };

  const visitOpponent = (epd: Epd, incidence: number, line: Line, ply: number): number => {
    if (!explorer.has(epd)) missing.add(epd);
    const position = explorer.get(epd);
    if (!position) {
      state.unavailable ||= explorer.has(epd);
      return 0;
    }
    const probabilities = repliesAt(epd, position);
    const listed = new Set(probabilities.map((reply) => reply.uci));
    const unlisted = 1 - probabilities.reduce((sum, reply) => sum + reply.probability, 0);
    const stored = new Set(movesAt(graph, epd).map((move) => move.uci));
    const covered = probabilities.map((reply) => {
      const childIncidence = incidence * reply.probability;
      const needed = childIncidence >= threshold;
      if (!needed && !stored.has(reply.uci)) return reply.probability;
      addEdge(epd, reply.uci, childIncidence);
      const childCoverage = visit(reply.epdAfter, childIncidence, [...line, reply.uci], ply + 1);
      return reply.probability * (needed ? childCoverage : 1);
    });
    movesAt(graph, epd)
      .filter((move) => !listed.has(move.uci))
      .forEach((move) => {
        addEdge(epd, move.uci, 0);
        visit(move.epdAfter, 0, [...line, move.uci], ply + 1);
      });
    return Math.max(0, unlisted) + covered.reduce((sum, value) => sum + value, 0);
  };

  const visit = (epd: Epd, incidence: number, line: Line, ply: number): number => {
    record(epd, incidence, line);
    if (ply >= MAX_PLIES) return 1;
    return isOwnTurn(graph, epd) ? visitOwn(epd, incidence, line, ply) : visitOpponent(epd, incidence, line, ply);
  };

  return {
    visit,
    positions,
    moveIncidence,
    gaps,
    missing,
    get unavailable() {
      return state.unavailable;
    },
  };
}

function toGapCandidate(epd: Epd, position: PositionIncidence | undefined): GapCandidate {
  return { epd, line: position?.line ?? [], incidence: Math.min(1, position?.incidence ?? 0) };
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
