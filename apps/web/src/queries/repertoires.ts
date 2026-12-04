import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import type { Side } from '@chessbook/domain/chess/side';
import type { AutofillWeights } from '@chessbook/domain/repertoire/autofill-weights';
import {
  autofill,
  createRepertoire,
  deleteRepertoire,
  getRepertoireGaps,
  getRepertoireOverview,
  getRepertoireTree,
  listRepertoires,
  removeAutofilled,
  removeMove,
  trimRepertoire,
  updateRepertoire,
  type MoveRef,
  type RepertoirePatch,
} from '../api/repertoires';
import { repertoireListPollDelay, sortRepertoires, UPDATING_POLL_MS, type ListPollWatch } from '../lib/repertoire-list';
import { practiceKeys } from './practice';

export const repertoireKeys = {
  list: () => ['repertoires'] as const,
  /** prefix of every query about any one repertoire */
  all: () => ['repertoire'] as const,
  /** prefix of every query about one repertoire (overview, tree, gaps, position reports) */
  detail: (id: string) => ['repertoire', id] as const,
  overview: (id: string) => ['repertoire', id, 'overview'] as const,
  tree: (id: string) => ['repertoire', id, 'tree'] as const,
  gaps: (id: string, limit: number) => ['repertoire', id, 'gaps', limit] as const,
  report: (id: string, line: string) => ['repertoire', id, 'report', line] as const,
};

/**
 * Every repertoire with coverage, mastery and due counts, White first; polled while some coverage is unknown.
 *
 * @example const repertoires = useRepertoires(); repertoires.data?.map(…)
 */
export function useRepertoires() {
  const watch = useRef<ListPollWatch>({ changedAt: 0 });
  return useQuery({
    queryKey: repertoireKeys.list(),
    queryFn: async () => sortRepertoires(await listRepertoires()),
    refetchInterval: (query) => {
      const next = repertoireListPollDelay(query.state.data, watch.current, Date.now());
      watch.current = next.watch;
      return next.delay;
    },
  });
}

/** Overview of one repertoire, polled while `updating`. */
export function useRepertoireOverview(id: string) {
  return useQuery({
    queryKey: repertoireKeys.overview(id),
    queryFn: () => getRepertoireOverview(id),
    enabled: id !== '',
    retry: false,
    refetchInterval: (query) => (query.state.data?.updating ? UPDATING_POLL_MS : false),
  });
}

/** The repertoire tree (tree screen, answered replies in the builder); disabled while `id` is empty. */
export function useRepertoireTree(id: string) {
  return useQuery({ queryKey: repertoireKeys.tree(id), queryFn: () => getRepertoireTree(id), enabled: id !== '' });
}

/** The `limit` biggest gaps, polled while the overview says coverage is `updating`. */
export function useRepertoireGaps(id: string, limit: number, updating: boolean) {
  return useQuery({
    queryKey: repertoireKeys.gaps(id, limit),
    queryFn: () => getRepertoireGaps(id, limit),
    refetchInterval: updating ? UPDATING_POLL_MS : false,
  });
}

/**
 * Marks everything derived from a repertoire as stale (after saving, removing or autofilling moves).
 *
 * @example const invalidate = useInvalidateRepertoire(); await invalidate(id);
 */
export function useInvalidateRepertoire() {
  const client = useQueryClient();
  return useCallback(
    (id: string) =>
      Promise.all([
        client.invalidateQueries({ queryKey: repertoireKeys.detail(id) }),
        client.invalidateQueries({ queryKey: repertoireKeys.list() }),
        client.invalidateQueries({ queryKey: practiceKeys.overview() }),
      ]),
    [client],
  );
}

export function useCreateRepertoire() {
  const invalidate = useInvalidateRepertoire();
  return useMutation({
    mutationFn: ({ name, side }: { name: string; side: Side }) => createRepertoire(name, side),
    onSuccess: (repertoire) => invalidate(repertoire.id),
  });
}

export function useUpdateRepertoire(id: string) {
  const invalidate = useInvalidateRepertoire();
  return useMutation({
    mutationFn: (patch: RepertoirePatch) => updateRepertoire(id, patch),
    onSuccess: () => invalidate(id),
  });
}

/** Drops the deleted repertoire's queries instead of refetching them (a refetch would 404 and unmount the caller). */
export function useDeleteRepertoire(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => deleteRepertoire(id),
    onSuccess: () => {
      client.removeQueries({ queryKey: repertoireKeys.detail(id) });
      void client.invalidateQueries({ queryKey: repertoireKeys.list() });
      void client.invalidateQueries({ queryKey: practiceKeys.overview() });
    },
  });
}

export function useRemoveAutofilled(id: string) {
  const invalidate = useInvalidateRepertoire();
  return useMutation({ mutationFn: () => removeAutofilled(id), onSuccess: () => invalidate(id) });
}

/** Removes a saved move and every move only reachable through it; invalidates the repertoire's queries when settled. */
export function useRemoveBranch(id: string) {
  const invalidate = useInvalidateRepertoire();
  return useMutation({ mutationFn: (move: MoveRef) => removeMove(id, move), onSettled: () => invalidate(id) });
}

/** `dryRun` only counts the moves a trim would remove, so it changes nothing. */
export function useTrimRepertoire(id: string) {
  const invalidate = useInvalidateRepertoire();
  return useMutation({
    mutationFn: (dryRun: boolean) => trimRepertoire(id, dryRun),
    onSuccess: (_delta, dryRun) => (dryRun ? undefined : invalidate(id)),
  });
}

/**
 * One autofill pass (whole repertoire, or from `gapEpd`); the caller invalidates once its run of passes ends,
 * through {@link useInvalidateRepertoire}.
 */
export function useAutofillPass(id: string) {
  return useMutation({
    mutationFn: ({ weights, gapEpd }: { weights: AutofillWeights; gapEpd?: string | undefined }) =>
      autofill(id, weights, gapEpd),
  });
}
