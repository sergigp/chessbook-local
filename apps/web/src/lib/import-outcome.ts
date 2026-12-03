import type { SyncReport } from '@chessbook/domain/games/sync-report';
import type { ImportReport } from '@chessbook/domain/repertoire/import-report';
import type { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';

/** What an import did, whatever its source. */
export type ImportOutcome =
  | { readonly kind: 'pgn'; readonly report: ImportReport }
  | { readonly kind: 'games'; readonly sync: SyncReport; readonly delta: RepertoireDelta };
