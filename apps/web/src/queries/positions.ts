import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { Side } from '@chessbook/domain/chess/side';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { PositionReport } from '@chessbook/domain/explorer/position-report';
import { addLine, removeMove, restoreMove, saveNote, setMoveDisabled } from '../api/repertoires';
import { getPlans, getPositionReport, recordEvaluation, type BrowserEvaluation } from '../api/positions';
import { lineKey } from '../lib/line-param';
import { isStreaming, pendingPollDelay, withMoveAction, withSavedMove, type MoveAction } from '../lib/position-report';
import { repertoireKeys, useInvalidateRepertoire } from './repertoires';

/** How long a position report stays fresh before a revisit refetches it. */
const REPORT_STALE_MS = 10_000;

export const positionKeys = {
  plans: (side: Side, line: string) => ['plans', side, line] as const,
};

export interface MoveActionResult {
  readonly removed: number;
  /** restores the removed move exactly (single removed move only) */
  readonly undoToken?: string | undefined;
}

/**
 * Position report for the builder panel, refetched every 1.5 s while stats or evaluations are still streaming.
 *
 * @example const report = usePositionReport(id, line); report.data?.candidates
 */
export function usePositionReport(repertoireId: string, line: readonly Uci[]) {
  return useQuery({
    queryKey: repertoireKeys.report(repertoireId, lineKey(line)),
    queryFn: () => getPositionReport(repertoireId, line),
    staleTime: REPORT_STALE_MS,
    // the previous position's report stays readable (opening name) while the next one loads; check isPlaceholderData
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      pendingPollDelay(query.state.data !== undefined && isStreaming(query.state.data), query.state.dataUpdateCount),
  });
}

/** Warms the report of a position the user is likely to go to next (hovered row, played move). */
export function usePrefetchReport(repertoireId: string) {
  const client = useQueryClient();
  return useCallback(
    (line: readonly Uci[]) =>
      void client.prefetchQuery({
        queryKey: repertoireKeys.report(repertoireId, lineKey(line)),
        queryFn: () => getPositionReport(repertoireId, line),
        staleTime: REPORT_STALE_MS,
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
    mutationFn: (line: readonly Uci[]) => addLine(repertoireId, line),
    onMutate: async (line) => {
      const parentKey = repertoireKeys.report(repertoireId, lineKey(line.slice(0, -1)));
      await client.cancelQueries({ queryKey: parentKey });
      client.setQueryData<PositionReport>(parentKey, (report) => report && withSavedMove(report, line));
    },
    onSettled: () => invalidate(repertoireId),
  });
}

/**
 * Remove / disable / note a saved move at the position reached by `line` (patched in the cache at once).
 * Resolves to the number of moves removed and, for a single removed move, its undo token (remove only).
 */
export function useMoveAction(repertoireId: string, line: readonly Uci[]) {
  const client = useQueryClient();
  const invalidate = useInvalidateRepertoire();
  const reportKey = repertoireKeys.report(repertoireId, lineKey(line));
  return useMutation({
    onMutate: async (action: MoveAction) => {
      await client.cancelQueries({ queryKey: reportKey });
      client.setQueryData<PositionReport>(reportKey, (report) => report && withMoveAction(report, action));
    },
    mutationFn: (action: MoveAction) => applyMoveAction(repertoireId, action),
    onSettled: () => invalidate(repertoireId),
  });
}

export interface RestoreRequest {
  readonly repertoireId: string;
  readonly token: string;
}

/**
 * Undo of a single removal: puts the move back with its source, disabled flag, practice history and note. The
 * repertoire travels with the token, so an undo lands in the repertoire the move was removed from.
 */
export function useRestoreMove() {
  const invalidate = useInvalidateRepertoire();
  return useMutation({
    mutationFn: ({ repertoireId, token }: RestoreRequest) => restoreMove(repertoireId, token),
    onSettled: (_data, _error, { repertoireId }) => invalidate(repertoireId),
  });
}

/**
 * Typical plans for the repertoire side from this position (masters data), only while enabled. A pending answer
 * (masters line still loading on the server) is refetched every 1.5 s; a complete one is kept for the session.
 */
export function usePlans(line: readonly Uci[], side: Side, enabled: boolean) {
  return useQuery({
    queryKey: positionKeys.plans(side, lineKey(line)),
    queryFn: () => getPlans(line, side),
    select: (answer) => answer.plans,
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    refetchInterval: (query) => pendingPollDelay(query.state.data?.pending ?? false, query.state.dataUpdateCount),
  });
}

/** Sends a deeper browser Stockfish evaluation to the server cache; a failure only loses that cache entry. */
export function useRecordEvaluation() {
  return useMutation({ mutationFn: (evaluation: BrowserEvaluation) => recordEvaluation(evaluation) });
}

async function applyMoveAction(repertoireId: string, action: MoveAction): Promise<MoveActionResult> {
  const move = { epd: action.epd, uci: action.uci };
  switch (action.kind) {
    case 'remove': {
      const { removed, undoToken } = await removeMove(repertoireId, move);
      return { removed, undoToken };
    }
    case 'disable':
      await setMoveDisabled(repertoireId, move, action.disabled);
      return { removed: 0 };
    case 'note':
      await saveNote(repertoireId, move, action.text);
      return { removed: 0 };
    default: {
      const never: never = action;
      return never;
    }
  }
}
