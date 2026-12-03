import { useEffect, useRef, useState } from 'react';

/** Default delay between auto-played moves. */
export const STEP_MS = 280;

export interface SteppedLine<T> {
  /** the line to display right now */
  readonly line: readonly T[];
  /** true while catching up with the target line */
  readonly animating: boolean;
}

/**
 * Animates a line forward one move at a time.
 * When `target` extends the displayed line, the first extra move is shown at once and the following ones every
 * `stepMs` ms (so the board animates each move and plays its sound). Any other change (going back, switching
 * branch) is shown at once.
 *
 * @example const { line: shown } = useSteppedLine(step.line);
 *          <Chessboard epd={epdAfterLine(shown)} lastMove={shown.at(-1)} … />
 */
export function useSteppedLine<T>(target: readonly T[], stepMs: number = STEP_MS): SteppedLine<T> {
  const [shown, setShown] = useState<readonly T[]>(target);
  const inBurst = useRef(false);
  const extending = startsWith(target, shown) && target.length > shown.length;

  if (!extending && !sameLine(shown, target)) setShown(target);

  useEffect(() => {
    if (!extending) {
      inBurst.current = false;
      return;
    }
    const delay = inBurst.current ? stepMs : 0;
    inBurst.current = true;
    const timer = setTimeout(() => setShown(target.slice(0, shown.length + 1)), delay);
    return () => clearTimeout(timer);
  }, [extending, shown, target, stepMs]);

  return { line: extending ? shown : target, animating: extending };
}

function startsWith<T>(line: readonly T[], prefix: readonly T[]): boolean {
  return prefix.length <= line.length && prefix.every((move, index) => line[index] === move);
}

function sameLine<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && startsWith(a, b);
}
