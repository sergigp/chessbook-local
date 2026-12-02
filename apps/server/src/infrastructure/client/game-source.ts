import type { GameSourceName } from '@chessbook/domain/games/game-source';

export interface ImportedGame {
  /** `<source>:<native id>` */
  readonly id: string;
  readonly source: GameSourceName;
  readonly url: string;
  readonly playedAt: string;
  readonly white: string;
  readonly black: string;
  readonly whiteRating?: number | undefined;
  readonly blackRating?: number | undefined;
  readonly result: '1-0' | '0-1' | '1/2-1/2' | '*';
  readonly timeClass: string;
  readonly pgn: string;
}

export interface PlayerRatings {
  readonly bullet?: number | undefined;
  readonly blitz?: number | undefined;
  readonly rapid?: number | undefined;
  readonly classical?: number | undefined;
}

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
      readonly isStored?: ((id: string, playedAt: string) => Promise<boolean>) | undefined;
    },
  ): Promise<ImportedGame[]>;
  ratings(username: string): Promise<PlayerRatings | undefined>;
}

// TODO(A6): lichess-game-source.ts and chesscom-game-source.ts in infrastructure/client implementing GameSource.
