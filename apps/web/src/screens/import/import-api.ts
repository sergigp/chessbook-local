import type { GameSourceName } from '@chessbook/domain/games/game-source';
import { SyncReport } from '@chessbook/domain/games/sync-report';
import { ImportReport } from '@chessbook/domain/repertoire/import-report';
import { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { api, unwrap } from '../../app/api-client';

export type GamesSource = GameSourceName | 'all';

/** What an import did, whatever its source. */
export type ImportOutcome =
  | { readonly kind: 'pgn'; readonly report: ImportReport }
  | { readonly kind: 'games'; readonly sync: SyncReport; readonly delta: RepertoireDelta };

export async function importPgn(repertoireId: string, pgn: string): Promise<ImportOutcome> {
  const report = ImportReport.parse(
    await unwrap(api.api.repertoires[':id'].import.$post({ param: { id: repertoireId }, json: { pgn } })),
  );
  return { kind: 'pgn', report };
}

export async function importStudy(repertoireId: string, studyUrl: string): Promise<ImportOutcome> {
  const report = ImportReport.parse(
    await unwrap(api.api.repertoires[':id'].import.$post({ param: { id: repertoireId }, json: { studyUrl } })),
  );
  return { kind: 'pgn', report };
}

/** Syncs my recent games first, then builds the repertoire from every stored game. */
export async function importFromGames(
  repertoireId: string,
  source: GamesSource,
  minGames: number,
  onPhase: (phase: 'syncing' | 'building') => void,
): Promise<ImportOutcome> {
  onPhase('syncing');
  const sync = SyncReport.parse(await unwrap(api.api.games.sync.$post()));
  onPhase('building');
  const delta = RepertoireDelta.parse(
    await unwrap(
      api.api.games['import-repertoire'].$post({
        json: { repertoireId: repertoireId as RepertoireId, source, minGames },
      }),
    ),
  );
  return { kind: 'games', sync, delta };
}
