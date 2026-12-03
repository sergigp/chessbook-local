import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { importRepertoireFromGames, syncGames, type GamesSource } from '../api/games';
import { importPgn, importStudy } from '../api/repertoires';
import type { ImportOutcome } from '../lib/import-outcome';
import { gameKeys } from './games';
import { practiceKeys } from './practice';
import { repertoireKeys } from './repertoires';

export type ImportPhase = 'syncing' | 'building';

/** What to import into a repertoire. */
export type ImportRequest =
  | { readonly kind: 'pgn'; readonly pgn: string }
  | { readonly kind: 'study'; readonly studyUrl: string }
  | {
      readonly kind: 'games';
      readonly source: GamesSource;
      readonly minGames: number;
      readonly onPhase?: (phase: ImportPhase) => void;
    };

/**
 * Imports moves into repertoire `id`; afterwards its own queries, the repertoire list, the due counts and the
 * games review (moves now in the repertoire) are stale.
 */
export function useImportRepertoire(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (request: ImportRequest) => runImport(id, request),
    onSuccess: () => invalidateAfterImport(client, id),
  });
}

/** Adds the moves I played in at least 3 of my stored games (every source), without syncing first. */
export function useImportFromStoredGames(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => importRepertoireFromGames(RepertoireId.parse(id), 'all', 3),
    onSuccess: () => invalidateAfterImport(client, id),
  });
}

async function runImport(id: string, request: ImportRequest): Promise<ImportOutcome> {
  switch (request.kind) {
    case 'pgn':
      return { kind: 'pgn', report: await importPgn(id, request.pgn) };
    case 'study':
      return { kind: 'pgn', report: await importStudy(id, request.studyUrl) };
    case 'games': {
      request.onPhase?.('syncing');
      const sync = await syncGames();
      request.onPhase?.('building');
      const delta = await importRepertoireFromGames(RepertoireId.parse(id), request.source, request.minGames);
      return { kind: 'games', sync, delta };
    }
    default: {
      const never: never = request;
      return never;
    }
  }
}

function invalidateAfterImport(client: QueryClient, id: string): Promise<unknown> {
  return Promise.all([
    client.invalidateQueries({ queryKey: repertoireKeys.detail(id) }),
    client.invalidateQueries({ queryKey: repertoireKeys.list() }),
    client.invalidateQueries({ queryKey: practiceKeys.overview() }),
    client.invalidateQueries({ queryKey: gameKeys.reviews() }),
  ]);
}
