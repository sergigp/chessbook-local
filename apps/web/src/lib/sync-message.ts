import type { SyncReport } from '@chessbook/domain/games/sync-report';

/** Toast text summarising a sync: new games, then mistakes and gaps the re-review found, then source errors. */
export function syncMessage(report: SyncReport): string {
  const games = report.added === 0 ? 'No new games' : `${report.added} new ${report.added === 1 ? 'game' : 'games'}`;
  const found =
    report.added === 0 && report.mistakes === 0 && report.gaps === 0
      ? ''
      : `: ${report.mistakes} ${report.mistakes === 1 ? 'mistake' : 'mistakes'}, ${report.gaps} ${report.gaps === 1 ? 'gap' : 'gaps'}`;
  const errors = report.errors.length ? `. ${report.errors.join('. ')}` : '';
  return `${games}${found}${errors}`;
}
