import type { GameSourceName } from '@chessbook/domain/games/game-source';
import type { GameId } from '../../domain/games/game-id';
import type { ImportedGame } from '../../domain/games/imported-game';
import type { PlayerRatings } from '../../domain/games/player-ratings';

/** Recent games and ratings of a public player (Lichess with token, Chess.com public API). */
export interface GameSource {
  readonly name: GameSourceName;
  recentGames(
    username: string,
    options: {
      readonly since?: Date | undefined;
      readonly max: number;
      /** whether a game (`<source>:<native id>`) is already stored; lets a source skip stored games instead of
       * counting them against `max` */
      readonly isStored?: ((id: GameId, playedAt: string) => Promise<boolean>) | undefined;
    },
  ): Promise<ImportedGame[]>;
  ratings(username: string): Promise<PlayerRatings | undefined>;
}
