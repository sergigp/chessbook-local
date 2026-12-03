import type { Side } from '@chessbook/domain/chess/side';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import type { Settings } from '@chessbook/domain/settings/settings';
import type { ImportOutcome } from './import-outcome';
import { plural } from './plural';

export type ImportSource = 'pgn' | 'study' | 'games';

/** The import sources to choose from, in order. */
export const IMPORT_SOURCES: readonly {
  readonly id: ImportSource;
  readonly title: string;
  readonly description: string;
}[] = [
  { id: 'pgn', title: 'PGN file', description: 'Games and variations from a file or pasted text' },
  { id: 'study', title: 'Lichess study', description: 'Every chapter of a public study' },
  { id: 'games', title: 'Your games', description: 'The moves you play most on Lichess and Chess.com' },
];

/** What an import from my games is doing: fetching the games, then building the repertoire. */
export type GamesImportPhase = 'syncing' | 'building';

/** A site to import my games from, as the source picker shows it. */
export interface GamesSourceOption {
  readonly id: GameSourceName | 'all';
  readonly label: string;
}

/** One figure of an import's result. */
export interface ImportStat {
  readonly label: string;
  readonly value: number;
}

/** What the result of an import shows. */
export interface ImportResultSummary {
  readonly added: number;
  readonly title: string;
  readonly stats: readonly ImportStat[];
  readonly errors: readonly string[];
}

/** What an import failed with: the HTTP status when the server answered. */
export interface ImportFailure {
  readonly status?: number;
  readonly message: string;
}

/** The error shown under an import form, and whether a missing username calls for the settings link. */
export interface ImportErrorNotice {
  readonly message: string;
  readonly offerSettings: boolean;
}

/** `Moves for White are added…`: the repertoire's side, or `your side` until the repertoire loads. */
export function repertoireSideName(side: Side | undefined): string {
  if (side === undefined) return 'your side';
  return side === 'white' ? 'White' : 'Black';
}

/** `Both` first, then each site I have a username on. */
export function gamesSourceOptions(
  settings: Pick<Settings, 'lichessUsername' | 'chesscomUsername'>,
): GamesSourceOption[] {
  return [
    { id: 'all', label: 'Both' },
    ...(settings.lichessUsername ? [{ id: 'lichess' as const, label: `Lichess (${settings.lichessUsername})` }] : []),
    ...(settings.chesscomUsername
      ? [{ id: 'chesscom' as const, label: `Chess.com (${settings.chesscomUsername})` }]
      : []),
  ];
}

export function minGamesDescription(minGames: number): string {
  return `Only moves you or your opponents played in at least ${plural(minGames, 'game')}`;
}

/** The submit button of the import from my games: what the import is doing while it runs. */
export function gamesImportButtonLabel(phase: GamesImportPhase | undefined): string {
  switch (phase) {
    case 'syncing':
      return 'Fetching your games…';
    case 'building':
      return 'Building your repertoire…';
    case undefined:
      return 'Import from my games';
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

/** The moves added, the figures and the problems of an import, whatever its source. */
export function importResultSummary(outcome: ImportOutcome): ImportResultSummary {
  switch (outcome.kind) {
    case 'pgn':
      return {
        added: outcome.report.movesAdded,
        title: addedTitle(outcome.report.movesAdded),
        stats: [
          { label: 'Games read', value: outcome.report.gamesRead },
          { label: 'Moves added', value: outcome.report.movesAdded },
          { label: 'Alternatives kept', value: outcome.report.conflicts },
        ],
        errors: outcome.report.errors,
      };
    case 'games':
      return {
        added: outcome.delta.added,
        title: addedTitle(outcome.delta.added),
        stats: [
          { label: 'New games fetched', value: outcome.sync.added },
          { label: 'Moves added', value: outcome.delta.added },
        ],
        errors: outcome.sync.errors,
      };
    default: {
      const exhaustive: never = outcome;
      return exhaustive;
    }
  }
}

/** `2 problems while importing`. */
export function importProblemsSummary(count: number): string {
  return `${plural(count, 'problem')} while importing`;
}

/** A study Lichess did not return (5xx) gets advice; a missing username (422) gets the settings link. */
export function importErrorNotice(failure: ImportFailure, source: ImportSource): ImportErrorNotice {
  const studyFailed = source === 'study' && failure.status !== undefined && failure.status >= 500;
  return {
    message: studyFailed
      ? 'Lichess did not return this study. Check the URL and that the study is public or unlisted.'
      : failure.message,
    offerSettings: failure.status === 422 && /username/i.test(failure.message),
  };
}

function addedTitle(added: number): string {
  return added > 0 ? `${plural(added, 'move')} added` : 'No new moves';
}
