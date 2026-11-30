/** TanStack Query keys shared across screens (invalidate with these). */
export const queryKeys = {
  settings: () => ['settings'] as const,
  practiceOverview: () => ['practice', 'overview'] as const,
  repertoires: () => ['repertoires'] as const,
  /** prefix of every query about one repertoire (overview, tree, gaps, reports) */
  repertoire: (id: string) => ['repertoire', id] as const,
  repertoireOverview: (id: string) => ['repertoire', id, 'overview'] as const,
  repertoireTree: (id: string) => ['repertoire', id, 'tree'] as const,
  repertoireGaps: (id: string, limit: number) => ['repertoire', id, 'gaps', limit] as const,
  positionReport: (id: string, line: string) => ['repertoire', id, 'report', line] as const,
  plans: (side: string, line: string) => ['plans', side, line] as const,
  gameMistakes: () => ['games', 'review', 'mistake'] as const,
};
