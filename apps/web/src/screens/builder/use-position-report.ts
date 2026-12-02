import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { playLine } from '@chessbook/domain/chess/position';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { Plan } from '@chessbook/domain/explorer/plan';
import type { PositionReport } from '@chessbook/domain/explorer/position-report';
import type { SavedMove } from '@chessbook/domain/explorer/saved-move';
import { api, unwrap } from '../../app/api-client';
import { queryKeys } from '../../app/query-keys';
import { lineKey } from '../../repertoire/line-param';
import { useInvalidateRepertoire } from '../../repertoire/use-repertoire-queries';

/** Refetch interval while explorer stats or evaluations are still streaming in. */
export const PENDING_POLL_MS = 1500;
/** Stop polling a position after this many refetches (an eval the cloud never has). */
const MAX_PENDING_POLLS = 40;

/**
 * Position report for the builder panel, refetched every 1.5 s while `pending` or any candidate eval is pending.
 *
 * @example const report = usePositionReport(id, line); report.data?.candidates
 */
export function usePositionReport(repertoireId: string, line: readonly Uci[]) {
  return useQuery({
    queryKey: queryKeys.positionReport(repertoireId, lineKey(line)),
    queryFn: () => fetchReport(repertoireId, line),
    staleTime: 10_000,
    // the previous position's report stays readable (opening name) while the next one loads; check isPlaceholderData
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      query.state.data && isStreaming(query.state.data) && query.state.dataUpdateCount < MAX_PENDING_POLLS
        ? PENDING_POLL_MS
        : false,
  });
}

/** Warms the report of a position the user is likely to go to next (hovered row, played move). */
export function usePrefetchReport(repertoireId: string) {
  const client = useQueryClient();
  return useCallback(
    (line: readonly Uci[]) =>
      void client.prefetchQuery({
        queryKey: queryKeys.positionReport(repertoireId, lineKey(line)),
        queryFn: () => fetchReport(repertoireId, line),
        staleTime: 10_000,
      }),
    [client, repertoireId],
  );
}

/**
 * Saves `line` (walked opponent replies + final own move). The parent position's report is patched at once so the
 * move shows as saved while the request runs.
 */
export function useSaveLine(repertoireId: string) {
  const client = useQueryClient();
  const invalidate = useInvalidateRepertoire();
  return useMutation({
    mutationFn: (line: readonly Uci[]) =>
      unwrap(api.api.repertoires[':id'].moves.$post({ param: { id: repertoireId }, json: { line: [...line] } })),
    onMutate: async (line) => {
      const parentKey = queryKeys.positionReport(repertoireId, lineKey(line.slice(0, -1)));
      await client.cancelQueries({ queryKey: parentKey });
      client.setQueryData<PositionReport>(parentKey, (report) => report && withSavedMove(report, line));
    },
    onSettled: () => invalidate(repertoireId),
  });
}

export type MoveAction =
  | { readonly kind: 'remove'; readonly epd: string; readonly uci: string }
  | { readonly kind: 'disable'; readonly epd: string; readonly uci: string; readonly disabled: boolean }
  | { readonly kind: 'note'; readonly epd: string; readonly uci: string; readonly text: string };

export interface MoveActionResult {
  readonly removed: number;
  /** restores the removed move exactly (single removed move only) */
  readonly undoToken?: string | undefined;
}

/**
 * Remove / disable / note a saved move at the position reached by `line` (patched in the cache at once).
 * Resolves to the number of moves removed and, for a single removed move, its undo token (remove only).
 */
export function useMoveAction(repertoireId: string, line: readonly Uci[]) {
  const client = useQueryClient();
  const invalidate = useInvalidateRepertoire();
  const reportKey = queryKeys.positionReport(repertoireId, lineKey(line));
  return useMutation({
    onMutate: async (action: MoveAction) => {
      await client.cancelQueries({ queryKey: reportKey });
      client.setQueryData<PositionReport>(reportKey, (report) => report && withMoveAction(report, action));
    },
    mutationFn: async (action: MoveAction): Promise<MoveActionResult> => {
      const param = { id: repertoireId };
      const move = { epd: action.epd, uci: action.uci };
      switch (action.kind) {
        case 'remove': {
          const { removed, undoToken } = await unwrap(api.api.repertoires[':id'].moves.$delete({ param, json: move }));
          return { removed, undoToken };
        }
        case 'disable':
          await unwrap(
            api.api.repertoires[':id'].moves.$patch({ param, json: { ...move, disabled: action.disabled } }),
          );
          return { removed: 0 };
        case 'note': {
          const res = await api.api.repertoires[':id'].notes.$put({ param, json: { ...move, text: action.text } });
          if (!res.ok) throw new Error('Could not save the note');
          return { removed: 0 };
        }
        default: {
          const never: never = action;
          return never;
        }
      }
    },
    onSettled: () => invalidate(repertoireId),
  });
}

/** Undo of a single removal: puts the move back with its source, disabled flag, practice history and note. */
export function useRestoreMove(repertoireId: string) {
  const invalidate = useInvalidateRepertoire();
  return useMutation({
    mutationFn: (token: string) =>
      unwrap(api.api.repertoires[':id'].moves.restore.$post({ param: { id: repertoireId }, json: { token } })),
    onSettled: () => invalidate(repertoireId),
  });
}

/**
 * Typical plans for the repertoire side from this position (masters data), only while enabled. A pending answer
 * (masters line still loading on the server) is refetched every 1.5 s; a complete one is kept for the session.
 */
export function usePlans(line: readonly Uci[], side: Side, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.plans(side, lineKey(line)),
    queryFn: async (): Promise<{ plans: Plan[]; pending: boolean }> =>
      unwrap(api.api.positions.plans.$get({ query: { line: lineKey(line), side } })),
    select: (answer) => answer.plans,
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    refetchInterval: (query) =>
      query.state.data?.pending && query.state.dataUpdateCount < MAX_PENDING_POLLS ? PENDING_POLL_MS : false,
  });
}

/** Sends a deeper browser Stockfish evaluation to the server cache (fire and forget). */
export function recordBrowserEvaluation(evaluation: {
  readonly epd: string;
  readonly cp?: number | undefined;
  readonly mate?: number | undefined;
  readonly depth: number;
  readonly bestUci?: string | undefined;
}): void {
  const { epd, cp, mate, depth, bestUci } = evaluation;
  const score = mate !== undefined ? { mate } : cp !== undefined ? { cp } : undefined;
  if (!score) return;
  void api.api.positions.evaluation
    .$post({ json: { epd, depth, ...score, ...(bestUci ? { bestUci } : {}) } })
    .catch(() => undefined);
}

/** True while the server is still filling the report in (stats, position eval or candidate evals). */
export function isStreaming(report: PositionReport): boolean {
  return (
    report.pending || report.evaluationPending || report.candidates.some((candidate) => candidate.evaluationPending)
  );
}

async function fetchReport(repertoireId: string, line: readonly Uci[]): Promise<PositionReport> {
  return (await unwrap(
    api.api.positions.report.$get({ query: { repertoireId, line: lineKey(line) } }),
  )) as PositionReport;
}

/** The report after a saved-move action (optimistic update). */
export function withMoveAction(report: PositionReport, action: MoveAction): PositionReport {
  switch (action.kind) {
    case 'remove':
      return {
        ...report,
        savedMoves: report.savedMoves.filter((move) => move.uci !== action.uci),
        candidates: report.candidates.map((candidate) =>
          candidate.uci === action.uci ? { ...candidate, inRepertoire: false } : candidate,
        ),
      };
    case 'disable':
      return { ...report, savedMoves: patchMove(report.savedMoves, action.uci, { disabled: action.disabled }) };
    case 'note':
      return { ...report, savedMoves: patchMove(report.savedMoves, action.uci, { note: action.text || undefined }) };
    default: {
      const never: never = action;
      return never;
    }
  }
}

function patchMove(moves: readonly SavedMove[], uci: string, patch: Partial<SavedMove>): SavedMove[] {
  return moves.map((move) => (move.uci === uci ? { ...move, ...patch } : move));
}

/** The report with the last move of `line` marked as saved (optimistic update). */
export function withSavedMove(report: PositionReport, line: readonly Uci[]): PositionReport {
  const uci = line.at(-1);
  const played = playLine([...line])?.at(-1);
  if (!uci || !played || report.savedMoves.some((move) => move.uci === uci)) return report;
  const saved: SavedMove = {
    uci,
    san: played.san,
    epdAfter: played.epdAfter,
    mine: report.myTurn,
    source: 'manual',
    disabled: false,
  };
  return {
    ...report,
    savedMoves: [...report.savedMoves, saved],
    candidates: report.candidates.map((candidate) =>
      candidate.uci === uci ? { ...candidate, inRepertoire: true } : candidate,
    ),
  };
}
