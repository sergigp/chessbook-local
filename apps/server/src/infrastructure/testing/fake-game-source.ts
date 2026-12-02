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
      // like the real sources: newest games on a first sync, oldest games after `since` on an incremental one
      const { since, max } = options;
      return games
        .filter((game) => !since || new Date(game.playedAt) > since)
        .toSorted((a, b) => (since ? a.playedAt.localeCompare(b.playedAt) : b.playedAt.localeCompare(a.playedAt)))
        .slice(0, max);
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
