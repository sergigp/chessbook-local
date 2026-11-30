/** How long a rejected move stays on the board before it is taken back. */
export const REJECTION_MS = 500;

export interface RejectionSteps {
  /** show the wrong move and flash it red */
  readonly show: () => void;
  /** take it back (animated) */
  readonly revert: () => void;
}

/** Runs the show → wait → revert sequence. Returns a cancel function that skips a pending revert. */
export function runRejection(steps: RejectionSteps, delayMs: number = REJECTION_MS): () => void {
  steps.show();
  const timer = setTimeout(steps.revert, delayMs);
  return () => clearTimeout(timer);
}
