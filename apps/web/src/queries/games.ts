import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GameSourceName } from '@chessbook/domain/games/game-source';
import { getGameReview, getOpeningPerformance, getPlayerRatings, syncGames, type ReviewKind } from '../api/games';
import { practiceKeys } from './practice';

export const gameKeys = {
  /** prefix of every review query, whatever its kind */
  reviews: () => ['games', 'review'] as const,
  review: (kind: ReviewKind | 'all') => ['games', 'review', kind] as const,
  performance: () => ['games', 'performance'] as const,
};

/** Reviewed moments of my games: every kind, or only `kind`. */
export function useGameReview(kind?: ReviewKind, options: { retry?: boolean } = {}) {
  return useQuery({
    queryKey: gameKeys.review(kind ?? 'all'),
    queryFn: () => getGameReview(kind),
    ...(options.retry === false ? { retry: false } : {}),
  });
}

export function useOpeningPerformance() {
  return useQuery({ queryKey: gameKeys.performance(), queryFn: getOpeningPerformance });
}

/** Pulls my recent games: the review, the performance and the due counts change. */
export function useSyncGames() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: syncGames,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: gameKeys.reviews() }),
        client.invalidateQueries({ queryKey: gameKeys.performance() }),
        client.invalidateQueries({ queryKey: practiceKeys.overview() }),
      ]),
  });
}

/** Reads my current ratings on a game site; stores nothing. */
export function useDetectRatings() {
  return useMutation({ mutationFn: (source: GameSourceName) => getPlayerRatings(source) });
}
