import type { RepertoireMoveId } from '@chessbook/domain/repertoire/repertoire-move-id';
import { START_EPD, type Epd } from '@chessbook/domain/chess/epd';
import { epdAfterLine, toStandardUci } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { PracticeMode } from '@chessbook/domain/practice/practice-mode';
import type { SessionSummary } from '@chessbook/domain/practice/session-summary';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';
import { findGraphMove, mastery, moveIncidence, ownMoves, routeTo, type PracticeGraph } from './practice-graph';
import type { PendingCard, PracticePrompt, PracticeState } from './practice-session';
import type { ReviewOutcome } from './review-log';
import { isDue, type SrsCard } from './srs-card';
import type { SrsGrade } from './srs-grade';

/** Uniform random number in [0, 1), injected so sessions are deterministic in tests. */
export type RandomSource = () => number;

/** Side effects of an answer the service must persist. */
export type PracticeEffect =
  | { readonly kind: 'mistake'; readonly moveId: RepertoireMoveId }
  | {
      readonly kind: 'review';
      readonly moveId: RepertoireMoveId;
      readonly grade: SrsGrade;
      readonly outcome: Exclude<ReviewOutcome, 'wrong'>;
      /** first grading of this card in the session (counts toward the daily goal) */
      readonly firstInSession: boolean;
    };

export interface AnswerOutcome {
  readonly state: PracticeState;
  readonly effects: readonly PracticeEffect[];
}

const MAX_LINE_PLIES = 200;

/** Due own moves across the graphs, highest incidence first, capped at `limit` (undefined = no cap). */
export function buildQueue(
  graphs: readonly PracticeGraph[],
  cards: ReadonlyMap<string, SrsCard>,
  now: Date,
  limit: number | undefined,
): PendingCard[] {
  return graphs
    .flatMap((graph) =>
      ownMoves(graph)
        .filter((move) => isDue(cards.get(move.id), now))
        .map((move) => ({ move, graph, incidence: moveIncidence(graph, move) })),
    )
    .toSorted((a, b) => b.incidence - a.incidence)
    .slice(0, limit)
    .map(({ move, graph }) => ({ moveId: move.id, repertoireId: graph.repertoireId, retry: false }));
}

/** Initial state: the first prompt, or done straight away when the queue is empty. */
export function startPractice(
  scope: { readonly mode: PracticeMode; readonly repertoireId?: RepertoireId | undefined; readonly side: Side },
  queue: readonly PendingCard[],
  graphs: readonly PracticeGraph[],
  random: RandomSource,
): PracticeState {
  const initial: PracticeState = {
    mode: scope.mode,
    repertoireId: scope.repertoireId,
    board: { repertoireId: scope.repertoireId, side: scope.side, line: [] },
    pending: [...queue],
    gradedMoveIds: [],
    retriedMoveIds: [],
    cleanMoveIds: [],
    correctMoveIds: [],
    correct: 0,
    wrong: 0,
  };
  return advance(initial, graphs, random, undefined);
}

/**
 * Plays `uci` at the prompt. Any enabled own move at the position is correct (graded on its own card); anything else
 * is a mistake and the same position is asked again. A prompt whose move is no longer practicable is dropped instead.
 */
export function answerPrompt(
  state: PracticeState,
  uci: string,
  graphs: readonly PracticeGraph[],
  random: RandomSource,
): AnswerOutcome {
  const graph = graphs.find((candidate) => candidate.repertoireId === state.board.repertoireId);
  const epd = epdAfterLine(state.board.line);
  if (!state.prompt || !graph || !epd) return { state: advance(state, graphs, random, undefined), effects: [] };
  const played = toStandardUci(epd, uci) ?? uci;
  const move = graph.movesAt.get(epd)?.find((candidate) => candidate.mine && candidate.uci === played);
  if (move) return success(state, state.prompt, move, graph, graphs, random);
  // The prompted move was deleted or disabled mid-session: drop the stale prompt rather than log a mistake against it.
  if (!findGraphMove(graphs, state.prompt.moveId)) {
    return {
      state: advance({ ...state, lastResult: undefined, wrongUci: undefined }, graphs, random, undefined),
      effects: [],
    };
  }
  return mistake(state, state.prompt, played);
}

/** Raises the hint level (1: opening name + note, 2: the move itself). */
export function raiseHint(state: PracticeState): PracticeState {
  if (!state.prompt) return state;
  return { ...state, prompt: { ...state.prompt, hintLevel: Math.min(2, state.prompt.hintLevel + 1) } };
}

/** The move the prompt asks for. */
export function expectedMove(state: PracticeState, graphs: readonly PracticeGraph[]): RepertoireMove | undefined {
  return state.prompt && findGraphMove(graphs, state.prompt.moveId)?.move;
}

export function summarise(
  state: PracticeState,
  graphs: readonly PracticeGraph[],
  cards: ReadonlyMap<string, SrsCard>,
  now: Date,
): SessionSummary {
  const practiced = state.gradedMoveIds.length;
  const correct = state.cleanMoveIds.length;
  return {
    practiced,
    correct,
    accuracy: practiced === 0 ? 0 : correct / practiced,
    mastery: mastery(graphs, cards, now),
    nextDueAt: nextDueAt(graphs, cards, now),
  };
}

/** Earliest due date among the graphs' own moves (moves never reviewed are due now). */
export function nextDueAt(
  graphs: readonly PracticeGraph[],
  cards: ReadonlyMap<string, SrsCard>,
  now: Date,
): string | undefined {
  return graphs
    .flatMap(ownMoves)
    .map((move) => cards.get(move.id)?.dueAt ?? now.toISOString())
    .toSorted((a, b) => new Date(a).getTime() - new Date(b).getTime())
    .at(0);
}

/** A failed card is re-asked at the end of the session at most this many times. */
export const MAX_RETRIES = 2;

export function gradeFor(prompt: PracticePrompt): SrsGrade {
  if (prompt.wrongAttempts >= 2 || prompt.hintLevel >= 2) return 'again';
  if (prompt.wrongAttempts === 1 || prompt.hintLevel === 1) return 'hard';
  return 'good';
}

function outcomeFor(prompt: PracticePrompt): Exclude<ReviewOutcome, 'wrong'> {
  if (prompt.hintLevel >= 2) return 'revealed';
  if (prompt.hintLevel === 1) return 'hinted';
  return 'correct';
}

function mistake(state: PracticeState, prompt: PracticePrompt, played: string): AnswerOutcome {
  return {
    state: {
      ...state,
      prompt: { ...prompt, wrongAttempts: prompt.wrongAttempts + 1 },
      wrong: state.wrong + 1,
      lastResult: 'wrong',
      wrongUci: played,
    },
    effects: [{ kind: 'mistake', moveId: prompt.moveId }],
  };
}

function success(
  state: PracticeState,
  prompt: PracticePrompt,
  move: RepertoireMove,
  graph: PracticeGraph,
  graphs: readonly PracticeGraph[],
  random: RandomSource,
): AnswerOutcome {
  const grade = gradeFor(prompt);
  const firstInSession = !state.gradedMoveIds.includes(move.id);
  const retries = state.retriedMoveIds.filter((id) => id === move.id).length;
  const failed = (prompt.wrongAttempts > 0 || prompt.hintLevel >= 2) && retries < MAX_RETRIES;
  const pending = state.pending.filter((card) => card.moveId !== move.id);
  const answered: PracticeState = {
    ...state,
    board: { ...state.board, line: [...state.board.line, move.uci] },
    pending: failed ? [...pending, { moveId: move.id, repertoireId: graph.repertoireId, retry: true }] : pending,
    retriedMoveIds: failed ? [...state.retriedMoveIds, move.id] : state.retriedMoveIds,
    gradedMoveIds: union(state.gradedMoveIds, move.id),
    cleanMoveIds: firstInSession && grade === 'good' ? union(state.cleanMoveIds, move.id) : state.cleanMoveIds,
    correctMoveIds: union(state.correctMoveIds, move.id),
    correct: state.correct + 1,
    lastResult: 'correct',
    wrongUci: undefined,
  };
  return {
    state: advance(answered, graphs, random, { graph, move, plan: prompt.plan }),
    effects: [{ kind: 'review', moveId: move.id, grade, outcome: outcomeFor(prompt), firstInSession }],
  };
}

interface AnsweredMove {
  readonly graph: PracticeGraph;
  readonly move: RepertoireMove;
  /** plan of the answered prompt */
  readonly plan: readonly Uci[];
}

/** Next prompt: down the current line when possible, else a jump to the first pending card; done when none. */
function advance(
  state: PracticeState,
  graphs: readonly PracticeGraph[],
  random: RandomSource,
  answered: AnsweredMove | undefined,
): PracticeState {
  const current = {
    ...state,
    prompt: undefined,
    pending: state.pending.filter((card) => findGraphMove(graphs, card.moveId) !== undefined),
  };
  const continued = answered && continueLine(current, answered, random);
  return continued ?? jump(current, graphs);
}

function continueLine(state: PracticeState, answered: AnsweredMove, random: RandomSource): PracticeState | undefined {
  return state.mode === 'individual' ? continueWithDueReply(state, answered, random) : continuePlan(state, answered);
}

/** Individual moves: the opponent replies (weighted by probability) towards a position whose own move is due. */
function continueWithDueReply(
  state: PracticeState,
  { graph, move }: AnsweredMove,
  random: RandomSource,
): PracticeState | undefined {
  const candidates = (graph.movesAt.get(move.epdAfter) ?? [])
    .filter((reply) => !reply.mine)
    .flatMap((reply) => {
      const target = firstPendingAt(state, graph, reply.epdAfter);
      return target ? [{ reply, target, weight: graph.share.get(reply.id) ?? 0 }] : [];
    })
    .toSorted((a, b) => b.weight - a.weight);
  const chosen = pickWeighted(candidates, random);
  if (!chosen) return undefined;
  return promptAt(state, graph, [...state.board.line, chosen.reply.uci], chosen.target.id, []);
}

/** Complete lines: keep following the leaf line (re-planned from the played move when it was an alternative). */
function continuePlan(state: PracticeState, { graph, move, plan }: AnsweredMove): PracticeState | undefined {
  if (plan.length === 0) return undefined;
  const index = state.board.line.length - 1;
  const followed =
    plan[index] === move.uci ? [...plan] : [...state.board.line, ...extendToLeaf(graph, move.epdAfter, state)];
  return walkPlan(state, graph, followed, index + 1, move.epdAfter);
}

function jump(state: PracticeState, graphs: readonly PracticeGraph[]): PracticeState {
  const target = state.pending[0];
  const found = target && findGraphMove(graphs, target.moveId);
  const route = found && routeTo(found.graph, found.move.epd);
  if (!target || !found || !route) return { ...state, prompt: undefined };
  if (state.mode === 'individual' || target.retry) return promptAt(state, found.graph, route, found.move.id, []);
  const plan = [...route, found.move.uci, ...extendToLeaf(found.graph, found.move.epdAfter, state)];
  return walkPlan(state, found.graph, plan, 0, START_EPD) ?? promptAt(state, found.graph, route, found.move.id, []);
}

/** Auto-plays the plan from `from` (opponent moves, and own moves already correct in once-per-session mode). */
function walkPlan(
  state: PracticeState,
  graph: PracticeGraph,
  plan: readonly Uci[],
  from: number,
  fromEpd: Epd,
): PracticeState | undefined {
  if (from >= plan.length) return undefined;
  const move = graph.movesAt.get(fromEpd)?.find((candidate) => candidate.uci === plan[from]);
  if (!move) return undefined;
  const autoPlayed = !move.mine || (state.mode === 'lines-once-per-session' && state.correctMoveIds.includes(move.id));
  if (!autoPlayed) return promptAt(state, graph, plan.slice(0, from), move.id, plan);
  return walkPlan(state, graph, plan, from + 1, move.epdAfter);
}

/**
 * Follows the repertoire from `epd` to a leaf, preferring moves that are pending or lead to pending cards, then the
 * most likely ones.
 */
function extendToLeaf(graph: PracticeGraph, epd: Epd, state: PracticeState): Uci[] {
  const pendingIds = new Set(state.pending.map((card) => card.moveId));
  const leadsToPending = positionsLeadingTo(graph, pendingIds);
  const preferred = (current: Epd): RepertoireMove | undefined =>
    (graph.movesAt.get(current) ?? [])
      .map((move) => ({
        move,
        score: [
          pendingIds.has(move.id) ? 1 : 0,
          leadsToPending.has(move.epdAfter) ? 1 : 0,
          graph.share.get(move.id) ?? 0,
        ],
      }))
      .toSorted((a, b) => compareScores(b.score, a.score))
      .at(0)?.move;
  const follow = (current: Epd, visited: ReadonlySet<Epd>, extension: readonly Uci[]): Uci[] => {
    if (visited.has(current) || extension.length >= MAX_LINE_PLIES) return [...extension];
    const best = preferred(current);
    if (!best) return [...extension];
    return follow(best.epdAfter, new Set([...visited, current]), [...extension, best.uci]);
  };
  return follow(epd, new Set(), []);
}

/** Positions from which some pending move can be reached. */
function positionsLeadingTo(graph: PracticeGraph, pendingIds: ReadonlySet<string>): Set<Epd> {
  const moves = [...graph.movesAt.values()].flat();
  const expand = (reached: ReadonlySet<Epd>, frontier: ReadonlySet<Epd>): Set<Epd> => {
    if (frontier.size === 0) return new Set(reached);
    const next = new Set(
      moves.filter((move) => frontier.has(move.epdAfter) && !reached.has(move.epd)).map((move) => move.epd),
    );
    return expand(new Set([...reached, ...next]), next);
  };
  const starts = new Set(moves.filter((move) => pendingIds.has(move.id)).map((move) => move.epd));
  return expand(starts, starts);
}

function firstPendingAt(state: PracticeState, graph: PracticeGraph, epd: Epd): RepertoireMove | undefined {
  const ownAt = (graph.movesAt.get(epd) ?? []).filter((move) => move.mine);
  return state.pending
    .filter((card) => !card.retry)
    .map((card) => ownAt.find((move) => move.id === card.moveId))
    .find((move) => move !== undefined);
}

function promptAt(
  state: PracticeState,
  graph: PracticeGraph,
  line: readonly Uci[],
  moveId: RepertoireMoveId,
  plan: readonly Uci[],
): PracticeState {
  return {
    ...state,
    board: { repertoireId: graph.repertoireId, side: graph.side, line: [...line] },
    prompt: { moveId, wrongAttempts: 0, hintLevel: 0, plan: [...plan] },
  };
}

function pickWeighted<T extends { readonly weight: number }>(
  candidates: readonly T[],
  random: RandomSource,
): T | undefined {
  const total = candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
  if (total <= 0) return candidates[0];
  const target = random() * total;
  const cumulative = candidates.reduce<number[]>(
    (sums, candidate) => [...sums, (sums.at(-1) ?? 0) + candidate.weight],
    [],
  );
  return candidates.find((_, index) => (cumulative[index] ?? 0) > target) ?? candidates.at(-1);
}

function compareScores(a: readonly number[], b: readonly number[]): number {
  const index = a.findIndex((value, position) => value !== b[position]);
  return index === -1 ? 0 : (a[index] ?? 0) - (b[index] ?? 0);
}

function union<Id extends string>(ids: readonly Id[], id: Id): Id[] {
  return ids.includes(id) ? [...ids] : [...ids, id];
}
