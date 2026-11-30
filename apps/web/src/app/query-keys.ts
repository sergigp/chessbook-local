/** TanStack Query keys shared across screens (invalidate with these). */
export const queryKeys = {
  settings: () => ['settings'] as const,
  practiceOverview: () => ['practice', 'overview'] as const,
};
