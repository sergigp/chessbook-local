/** Candidate rows shown before "Show more". */
export const VISIBLE_CANDIDATES = 6;

/** First `limit` rows unless expanded; how many are hidden. */
export function visibleRows<T>(rows: readonly T[], expanded: boolean, limit: number = VISIBLE_CANDIDATES) {
  const shown = expanded ? rows : rows.slice(0, limit);
  return { shown, hidden: rows.length - shown.length };
}

/**
 * The candidate's opening name without the family the position already shows ("Sicilian Defense: Alapin Variation"
 * → "Alapin Variation" inside the Sicilian); undefined when it is the same opening.
 */
export function candidateOpeningLabel(name: string | undefined, current: string | undefined): string | undefined {
  if (!name || name === current) return undefined;
  const family = current?.split(':')[0];
  return family && name.startsWith(`${family}: `) ? name.slice(family.length + 2) : name;
}
