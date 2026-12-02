import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../app/query-keys';

/** Marks everything an import changes as stale: the repertoire's own queries, the repertoire list, practice and games review. */
export function invalidateAfterImport(client: QueryClient, repertoireId: string): Promise<unknown> {
  return Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.repertoire(repertoireId) }),
    client.invalidateQueries({ queryKey: queryKeys.repertoires() }),
    client.invalidateQueries({ queryKey: queryKeys.practiceOverview() }),
    client.invalidateQueries({ queryKey: queryKeys.gamesReview() }),
  ]);
}
