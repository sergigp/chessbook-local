import { Result } from 'better-result';
import { NoUsernameConfigured } from '../games/errors';
import type { SyncReport } from '@chessbook/domain/games/sync-report';
import type { Settings } from '@chessbook/domain/settings/settings';
import type { GameId } from '../games/game-id';
import { createGame, usernameFor, type Game } from '../games/game';
import type { GameReviewer } from './game-reviewer';
import type { GameSource } from '../../infrastructure/repositories/game-source';
import type { GameRepository } from '../../infrastructure/repositories/sqlite-game-repository';
import { settingsOrDefaults } from '../settings/stored-settings';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';

/** Games fetched per source and sync (first sync: the source's recent archives). */
export const SYNC_MAX_GAMES = 200;

export interface GameSynchronizerDeps {
  readonly sources: readonly GameSource[];
  readonly games: GameRepository;
  readonly settings: SettingsRepository;
  readonly reviewer: GameReviewer;
}

export interface GameSynchronizer {
  /**
   * Fetches games newer than the latest stored one of the username from every source with a configured username, stores the new ones
   * and re-reviews all stored games. A failing source is reported in `errors` without failing the others.
   */
  sync(): Promise<Result<SyncReport, NoUsernameConfigured>>;
}

interface SourceOutcome {
  readonly fetched: number;
  readonly added: number;
  readonly error?: string | undefined;
}

export function createGameSynchronizer(deps: GameSynchronizerDeps): GameSynchronizer {
  return {
    sync: async () => {
      const targets = configuredSources(deps.sources, settingsOrDefaults(await deps.settings.get()));
      if (targets.length === 0) {
        return Result.err(new NoUsernameConfigured({ message: 'Configure a Lichess or Chess.com username first' }));
      }
      const outcomes = await Promise.all(targets.map(({ source, username }) => syncSource(deps, source, username)));
      const counts = await deps.reviewer.reviewAll();
      return Result.ok(toReport(outcomes, counts));
    },
  };
}

function configuredSources(
  sources: readonly GameSource[],
  settings: Settings,
): { readonly source: GameSource; readonly username: string }[] {
  return sources.flatMap((source) => {
    const username = usernameFor(settings, source.name);
    return username ? [{ source, username }] : [];
  });
}

async function syncSource(deps: GameSynchronizerDeps, source: GameSource, username: string): Promise<SourceOutcome> {
  try {
    const latest = await deps.games.findLatest(source.name, username);
    const since = latest && new Date(latest.playedAt);
    const isStored = async (id: GameId): Promise<boolean> => (await deps.games.findById(id)) !== undefined;
    const imported = await source.recentGames(username, { since, max: SYNC_MAX_GAMES, isStored });
    const fresh = await newGames(
      deps.games,
      imported.flatMap((game) => createGame(game, username) ?? []),
    );
    // an overlapping sync may store the same games between the check and the insert: count only what this one stored
    const added = await deps.games.insert(fresh);
    return { fetched: imported.length, added };
  } catch (error) {
    return { fetched: 0, added: 0, error: `${source.name}: ${error instanceof Error ? error.message : String(error)}` };
  }
}

async function newGames(repository: GameRepository, games: readonly Game[]): Promise<Game[]> {
  const stored = await Promise.all(games.map((game) => repository.findById(game.id)));
  return games.filter((game, index) => stored[index] === undefined);
}

function toReport(outcomes: readonly SourceOutcome[], counts: { mistakes: number; gaps: number }): SyncReport {
  return {
    fetched: outcomes.reduce((sum, outcome) => sum + outcome.fetched, 0),
    added: outcomes.reduce((sum, outcome) => sum + outcome.added, 0),
    mistakes: counts.mistakes,
    gaps: counts.gaps,
    errors: outcomes.flatMap((outcome) => (outcome.error ? [outcome.error] : [])),
  };
}
