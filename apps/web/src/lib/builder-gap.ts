import { formatSanLine } from './move-notation';

/** What the builder says about a position of mine without a saved move. */
export interface GapCallout {
  readonly title: string;
  readonly text: string;
  /** autofill is offered */
  readonly autofill: boolean;
}

/**
 * Whether the position needs a move at the repertoire's coverage threshold: it does when it is reached at least that
 * often, or when either is unknown.
 */
export function isPositionNeeded(incidence: number | undefined, threshold: number | undefined): boolean {
  return incidence === undefined || threshold === undefined || incidence >= threshold;
}

/** The callout for a position without a saved move: a gap to fill when needed, optional otherwise. */
export function gapCallout(needed: boolean): GapCallout {
  return needed
    ? {
        title: 'This position is a gap',
        text: 'Choose a move below, play one on the board, or let autofill pick one for you.',
        autofill: true,
      }
    : {
        title: 'No move saved here',
        text: 'This position is rare at your coverage depth, so it is optional.',
        autofill: false,
      };
}

/** Where autofill starts, for its dialog: `after 1.e4 e5`, or `from the start`. */
export function autofillTarget(sans: readonly string[]): string {
  return sans.length ? `after ${formatSanLine(sans)}` : 'from the start';
}
