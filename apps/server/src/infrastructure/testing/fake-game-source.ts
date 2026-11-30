import type { GameSourceName } from '@chessbook/domain/games/game-source';
import type { GameSource, ImportedGame, PlayerRatings } from '../client/game-source';

export function fakeGameSource(
  name: GameSourceName,
  games: ImportedGame[] = [],
  ratings?: PlayerRatings,
): GameSource & { requests: string[] } {
  const requests: string[] = [];
  return {
    name,
    requests,
    recentGames: async (username, options) => {
      requests.push(username);
      return games.filter((game) => !options.since || new Date(game.playedAt) > options.since).slice(0, options.max);
    },
    ratings: async () => ratings,
  };
}

export function failingGameSource(name: GameSourceName): GameSource {
  return {
    name,
    recentGames: async () => {
      throw new Error(`${name} unavailable`);
    },
    ratings: async () => {
      throw new Error(`${name} unavailable`);
    },
  };
}
