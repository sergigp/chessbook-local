import { Result } from 'better-result';
import { NoUsernameConfigured, PlayerNotFound } from '@chessbook/domain/games/errors';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import { usernameFor } from '../games/game';
import type { GameSource, PlayerRatings } from '../../infrastructure/client/game-source';
import type { SettingsRepository } from '../../infrastructure/repositories/sqlite-settings-repository';

export type DetectRatingsError = NoUsernameConfigured | PlayerNotFound;

export interface GameRatingsDetector {
  /** Current ratings of the configured username on a source (onboarding rating detection). */
  detect(source: GameSourceName): Promise<Result<PlayerRatings, DetectRatingsError>>;
}

export function createGameRatingsDetector(
  sources: readonly GameSource[],
  settings: SettingsRepository,
): GameRatingsDetector {
  return {
    detect: async (name) => {
      const username = usernameFor(await settings.get(), name);
      const source = sources.find((candidate) => candidate.name === name);
      if (!username || !source) {
        return Result.err(new NoUsernameConfigured({ message: `No ${name} username configured` }));
      }
      const ratings = await source.ratings(username);
      if (!ratings) return Result.err(new PlayerNotFound({ username, message: `${username} not found on ${name}` }));
      return Result.ok(ratings);
    },
  };
}
