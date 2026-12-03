import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { Uci } from '@chessbook/domain/chess/uci';
import type { PracticeStep } from '@chessbook/domain/practice/practice-step';
import {
  answerPractice,
  getPracticeHint,
  getPracticeOverview,
  resetPractice,
  resumePractice,
  startPractice,
} from '../api/practice';
import { repertoireKeys } from './repertoires';

/** How often the due count in the top bar refreshes. */
const OVERVIEW_POLL_MS = 60_000;

export const practiceKeys = {
  overview: () => ['practice', 'overview'] as const,
};

/** Due count, today's progress, streak and next due date; refreshed every minute for the top bar badge. */
export function usePracticeOverview() {
  return useQuery({
    queryKey: practiceKeys.overview(),
    queryFn: getPracticeOverview,
    retry: false,
    refetchInterval: OVERVIEW_POLL_MS,
  });
}

/** Starts a session, or resumes `sessionId`; a session that ends refreshes the due counts. */
export function useLoadPractice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      request,
    }: {
      sessionId?: string | undefined;
      request: Parameters<typeof startPractice>[0];
    }) => (sessionId ? resumePractice(sessionId) : startPractice(request)),
    onSuccess: (step) => refreshIfDone(client, step),
  });
}

export function useAnswerPractice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, uci }: { sessionId: string; uci: Uci }) => answerPractice(sessionId, uci),
    onSuccess: (step) => refreshIfDone(client, step),
  });
}

export function usePracticeHint() {
  return useMutation({ mutationFn: getPracticeHint });
}

/** Forgets every practice result: mastery and due counts change everywhere. */
export function useResetPractice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: resetPractice,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: practiceKeys.overview() }),
        client.invalidateQueries({ queryKey: repertoireKeys.list() }),
        client.invalidateQueries({ queryKey: repertoireKeys.all() }),
      ]),
  });
}

/** Refreshes the due counts after leaving a session part way: its answers changed them. */
export function useRefreshPracticeCounts() {
  const client = useQueryClient();
  return useCallback(() => refreshCounts(client), [client]);
}

function refreshIfDone(client: QueryClient, step: PracticeStep): void {
  if (step.status === 'done') refreshCounts(client);
}

function refreshCounts(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: practiceKeys.overview() });
  void client.invalidateQueries({ queryKey: repertoireKeys.list() });
}
