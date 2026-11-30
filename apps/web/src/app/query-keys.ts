/** TanStack Query keys shared across screens (invalidate with these). */
export const queryKeys = {
  settings: () => ['settings'] as const,
  practiceOverview: () => ['practice', 'overview'] as const,
  repertoires: () => ['repertoires'] as const,
  gamesReview: () => ['games', 'review'] as const,
  gamesPerformance: () => ['games', 'performance'] as const,
  modelGames: (line: string) => ['positions', 'model-games', line] as const,
  modelGame: (id: string) => ['positions', 'model-game', id] as const,
};
