import { z } from 'zod';
import { Epd, START_EPD } from '@chessbook/domain/chess/epd';
import type { Line } from '@chessbook/domain/chess/line';
import { playUci } from '@chessbook/domain/chess/position';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Evaluation } from '@chessbook/domain/explorer/evaluation';
import { totalGames } from '@chessbook/domain/explorer/results';
import type { ExplorerPosition } from '../explorer/explorer-position';
import { GapCandidate } from './gap-candidate';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { isWinningFor } from './line-end';
import { PositionIncidence } from './position-incidence';
import { enabledOwnMoves, isOwnTurn, movesAt, type RepertoireGraph } from './repertoire-graph';

/** Explorer answers known so far: a missing key is not looked up yet, `undefined` means unavailable. */
export type ExplorerSnapshot = ReadonlyMap<Epd, ExplorerPosition | undefined>;

/** Stored evaluations known so far: a missing key is not looked up yet, `undefined` means none stored. */
export type EvaluationSnapshot = ReadonlyMap<Epd, Evaluation | undefined>;

export interface LineEndInputs {
  readonly evaluations: EvaluationSnapshot;
  readonly winningThreshold: number;
}

/** Incidence, gaps and coverage of a repertoire against band explorer data (PLAN §5.2). JSON-serialisable. */
export const RepertoireAnalysis = z.object({
  /** every opponent-turn position reached had explorer data */
  complete: z.boolean(),
  /** 0..1, undefined when incomplete */
  coverage: z.number().optional(),
  positions: z.record(z.string(), PositionIncidence),
  /** incidence of each walked edge, keyed by `moveKey` */
  moveIncidence: z.record(z.string(), z.number()),
  /** biggest first */
  gaps: z.array(GapCandidate),
  /** walked positions outside ended lines without a stored evaluation; absent when none or without line-end inputs */
  unevaluated: z.array(Epd).optional(),
  /** walked positions outside ended lines, plus each line end, that had a stored evaluation; absent when none */
  evaluated: z.array(Epd).optional(),
  /** the positions where a line ended (subset of `evaluated`); absent when none */
  lineEnds: z.array(Epd).optional(),
});
export type RepertoireAnalysis = z.infer<typeof RepertoireAnalysis>;

export interface AnalysisResult {
  readonly analysis: RepertoireAnalysis;
  /** opponent-turn positions reached whose explorer data was not in the snapshot */
  readonly missing: readonly Epd[];
  /** walked positions (outside ended lines) whose evaluation is not in the snapshot */
  readonly missingEvaluations: readonly Epd[];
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
 * With `lineEnds`, a position whose evaluation is winning for the repertoire side ends its line: cov = 1, and no gap
 * is recorded at or after it, where only stored opponent replies are walked.
 */
export function analyseRepertoire(
  graph: RepertoireGraph,
  threshold: number,
  explorer: ExplorerSnapshot,
  lineEnds?: LineEndInputs,
): AnalysisResult {
  const walk = createWalk(graph, threshold, explorer, lineEnds);
  const coverage = walk.visit(START_EPD, 1, [], 0, false);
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
    ...(walk.unevaluated.size > 0 ? { unevaluated: [...walk.unevaluated] } : {}),
    ...(walk.evaluated.size > 0 ? { evaluated: [...walk.evaluated] } : {}),
    ...(walk.endedAt.size > 0 ? { lineEnds: [...walk.endedAt] } : {}),
  };
  return { analysis, missing: [...walk.missing], missingEvaluations: [...walk.missingEvaluations] };
}

interface PathIncidence extends PositionIncidence {
  readonly bestPath: number;
}

function createWalk(
  graph: RepertoireGraph,
  threshold: number,
  explorer: ExplorerSnapshot,
  lineEnds: LineEndInputs | undefined,
) {
  const positions = new Map<string, PathIncidence>();
  const moveIncidence = new Map<string, number>();
  const gaps = new Set<Epd>();
  const missing = new Set<Epd>();
  const missingEvaluations = new Set<Epd>();
  const unevaluated = new Set<Epd>();
  const evaluated = new Set<Epd>();
  const endedAt = new Set<Epd>();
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

  /** Whether the line ends here; tracks the evaluations to look up, the ones not stored, the stored ones and ends. */
  const endsHere = (epd: Epd): boolean => {
    if (!lineEnds) return false;
    if (!lineEnds.evaluations.has(epd)) {
      missingEvaluations.add(epd);
      return false;
    }
    const evaluation = lineEnds.evaluations.get(epd);
    if (!evaluation) {
      unevaluated.add(epd);
      return false;
    }
    evaluated.add(epd);
    const winning = isWinningFor(evaluation, graph.side, lineEnds.winningThreshold);
    if (winning) endedAt.add(epd);
    return winning;
  };

  const visitOwn = (epd: Epd, incidence: number, line: Line, ply: number, ended: boolean): number => {
    const own = enabledOwnMoves(graph, epd);
    if (own.length === 0) {
      if (incidence >= threshold && !ended) gaps.add(epd);
      return 0;
    }
    const share = incidence / own.length;
    const covered = own.map((move) => {
      addEdge(epd, move.uci, share);
      return visit(move.epdAfter, share, [...line, move.uci], ply + 1, ended);
    });
    return covered.reduce((sum, value) => sum + value, 0) / own.length;
  };

  const visitOpponent = (epd: Epd, incidence: number, line: Line, ply: number, ended: boolean): number => {
    if (!explorer.has(epd)) missing.add(epd);
    const position = explorer.get(epd);
    const stored = movesAt(graph, epd);
    if (!position) {
      state.unavailable ||= explorer.has(epd) && !ended;
      if (ended) visitUnlisted(epd, stored, line, ply, ended);
      return 0;
    }
    const probabilities = repliesAt(epd, position);
    const listed = new Set(probabilities.map((reply) => reply.uci));
    const unlisted = 1 - probabilities.reduce((sum, reply) => sum + reply.probability, 0);
    const storedUcis = new Set(stored.map((move) => move.uci));
    const covered = probabilities.map((reply) => {
      const childIncidence = incidence * reply.probability;
      const needed = childIncidence >= threshold && !ended;
      if (!needed && !storedUcis.has(reply.uci)) return reply.probability;
      addEdge(epd, reply.uci, childIncidence);
      const childCoverage = visit(reply.epdAfter, childIncidence, [...line, reply.uci], ply + 1, ended);
      return reply.probability * (needed ? childCoverage : 1);
    });
    visitUnlisted(
      epd,
      stored.filter((move) => !listed.has(move.uci)),
      line,
      ply,
      ended,
    );
    return Math.max(0, unlisted) + covered.reduce((sum, value) => sum + value, 0);
  };

  /** Stored replies without explorer odds: walked for their moves at incidence 0. */
  const visitUnlisted = (epd: Epd, moves: readonly RepertoireMove[], line: Line, ply: number, ended: boolean) =>
    moves.forEach((move) => {
      addEdge(epd, move.uci, 0);
      visit(move.epdAfter, 0, [...line, move.uci], ply + 1, ended);
    });

  const visit = (epd: Epd, incidence: number, line: Line, ply: number, ended: boolean): number => {
    record(epd, incidence, line);
    if (ply >= MAX_PLIES) return 1;
    const lineEnded = ended || endsHere(epd);
    const covered = isOwnTurn(graph, epd)
      ? visitOwn(epd, incidence, line, ply, lineEnded)
      : visitOpponent(epd, incidence, line, ply, lineEnded);
    return lineEnded ? 1 : covered;
  };

  return {
    visit,
    positions,
    moveIncidence,
    gaps,
    missing,
    missingEvaluations,
    unevaluated,
    evaluated,
    endedAt,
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
