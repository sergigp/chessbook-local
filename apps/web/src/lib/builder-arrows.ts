/** At most this many plan arrows are drawn. */
export const PLAN_ARROWS = 7;

/** An arrow on the builder board (a `BoardArrow` of the chessboard). */
export interface BuilderArrow {
  readonly from: string;
  readonly to: string;
  readonly brush: 'blue' | 'green' | 'amber';
}

/** What the builder board points at. */
export interface BuilderArrowsInput {
  readonly plans: readonly { readonly from: string; readonly to: string }[];
  /** my enabled saved moves */
  readonly saved: readonly string[];
  /** the move under the pointer in the panel */
  readonly hovered: string | undefined;
  /** the reply about to be auto-played */
  readonly upcoming: string | undefined;
}

/**
 * The builder's board arrows: the first plans in blue, saved moves in green, the upcoming reply and the hovered move in
 * amber. A hovered saved move is drawn once, in amber.
 */
export function builderArrows(input: BuilderArrowsInput): BuilderArrow[] {
  return [
    ...input.plans.slice(0, PLAN_ARROWS).map((plan): BuilderArrow => ({ from: plan.from, to: plan.to, brush: 'blue' })),
    ...input.saved.filter((uci) => uci !== input.hovered).map((uci) => uciArrow(uci, 'green')),
    ...(input.upcoming ? [uciArrow(input.upcoming, 'amber')] : []),
    ...(input.hovered ? [uciArrow(input.hovered, 'amber')] : []),
  ];
}

function uciArrow(uci: string, brush: BuilderArrow['brush']): BuilderArrow {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), brush };
}
