import type { RepertoireSummary } from '@chessbook/domain/repertoire/repertoire-summary';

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

/** The repertoire named by `id`, else the first one (list already White first); undefined for an empty list. */
export function treeRepertoire<T extends { readonly id: string }>(
  repertoires: readonly T[],
  id: string | undefined,
): T | undefined {
  return repertoires.find((item) => item.id === id) ?? repertoires[0];
}
