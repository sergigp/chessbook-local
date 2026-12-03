import { GameReviewItem } from '@chessbook/domain/games/game-review-item';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import { OpeningPerformance } from '@chessbook/domain/games/opening-performance';
import { PlayerRatingsResponse } from '@chessbook/domain/games/player-ratings-response';
import { SyncReport } from '@chessbook/domain/games/sync-report';
import { RepertoireDelta } from '@chessbook/domain/repertoire/repertoire-delta';
import type { RepertoireId } from '@chessbook/domain/repertoire/repertoire-id';
import { client, parsed } from './http';

const PlayerRatings = PlayerRatingsResponse;
export type PlayerRatings = PlayerRatingsResponse;

export type GamesSource = GameSourceName | 'all';

export type ReviewKind = GameReviewItem['kind'];

/** Pulls my recent games from the linked accounts. */
export function syncGames(): Promise<SyncReport> {
  return parsed(client.api.games.sync.$post(), SyncReport);
}

export function getGameReview(kind?: ReviewKind): Promise<GameReviewItem[]> {
  return parsed(client.api.games.review.$get({ query: kind ? { kind } : {} }), GameReviewItem.array());
}

export function getOpeningPerformance(): Promise<OpeningPerformance[]> {
  return parsed(client.api.games.performance.$get(), OpeningPerformance.array());
}

export function getPlayerRatings(source: GameSourceName): Promise<PlayerRatings> {
  return parsed(client.api.games.ratings.$get({ query: { source } }), PlayerRatings);
}

/** Adds the moves I played in at least `minGames` stored games to the repertoire. */
export function importRepertoireFromGames(
  repertoireId: RepertoireId,
  source: GamesSource,
  minGames: number,
): Promise<RepertoireDelta> {
  return parsed(
    client.api.games['import-repertoire'].$post({ json: { repertoireId, source, minGames } }),
    RepertoireDelta,
  );
}
