import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import type { RepertoireOverview } from '@chessbook/domain/repertoire/repertoire-overview';
import type { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';
import type { TreeNode } from '@chessbook/domain/repertoire/tree-node';
import { api, unwrap } from '../app/api-client';
import { queryKeys } from '../app/query-keys';

/** Poll interval while the server is still computing coverage / fetching explorer data. */
export const UPDATING_POLL_MS = 2000;

/** Poll interval of the repertoire list while some coverage is unknown. */
export const LIST_POLL_MS = 4000;

/** The repertoire list stops polling after this long without any change (explorer data may never arrive). */
export const LIST_POLL_STALL_MS = 120_000;

/** What the repertoire list looked like last and when it last changed. */
export interface ListPollWatch {
  readonly snapshot?: string | undefined;
  readonly changedAt: number;
}

/**
 * Every repertoire with coverage, mastery and due counts, White first.
 *
 * @example const repertoires = useRepertoires(); repertoires.data?.map(…)
 */
export function useRepertoires() {
  const watch = useRef<ListPollWatch>({ changedAt: 0 });
  return useQuery({
    queryKey: queryKeys.repertoires(),
    queryFn: async (): Promise<RepertoireSummary[]> =>
      sortRepertoires((await unwrap(api.api.repertoires.$get())) as RepertoireSummary[]),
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
    queryKey: queryKeys.repertoireOverview(id),
    queryFn: async (): Promise<RepertoireOverview> =>
      (await unwrap(api.api.repertoires[':id'].overview.$get({ param: { id } }))) as RepertoireOverview,
    enabled: id !== '',
    retry: false,
    refetchInterval: (query) => (query.state.data?.updating ? UPDATING_POLL_MS : false),
  });
}

/** The repertoire tree (browse screen, answered replies in the builder). */
export function useRepertoireTree(id: string) {
  return useQuery({
    queryKey: queryKeys.repertoireTree(id),
    queryFn: async (): Promise<TreeNode[]> =>
      (await unwrap(api.api.repertoires[':id'].tree.$get({ param: { id } }))) as TreeNode[],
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
        client.invalidateQueries({ queryKey: queryKeys.repertoire(id) }),
        client.invalidateQueries({ queryKey: queryKeys.repertoires() }),
        client.invalidateQueries({ queryKey: queryKeys.practiceOverview() }),
      ]),
    [client],
  );
}

/**
 * Polls every {@link LIST_POLL_MS} while some coverage is unknown, until the list has not changed for
 * {@link LIST_POLL_STALL_MS}; a changed list starts a new window.
 *
 * @example const { delay, watch } = repertoireListPollDelay(summaries, previous, Date.now());
 */
export function repertoireListPollDelay(
  summaries: readonly RepertoireSummary[] | undefined,
  watch: ListPollWatch,
  now: number,
): { delay: number | false; watch: ListPollWatch } {
  if (!summaries?.some((item) => item.coverage === undefined)) return { delay: false, watch: { changedAt: now } };
  const snapshot = JSON.stringify(summaries);
  const next = snapshot === watch.snapshot ? watch : { snapshot, changedAt: now };
  return { delay: now - next.changedAt >= LIST_POLL_STALL_MS ? false : LIST_POLL_MS, watch: next };
}

/** White repertoires first, then Black, each group in server order. */
export function sortRepertoires<T extends { readonly side: 'white' | 'black' }>(repertoires: readonly T[]): T[] {
  return [
    ...repertoires.filter((item) => item.side === 'white'),
    ...repertoires.filter((item) => item.side === 'black'),
  ];
}
