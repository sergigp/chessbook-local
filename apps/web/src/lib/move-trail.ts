/**
 * The line shown in the move list: the current line, plus the moves after it the user stepped back from.
 * Keeps `trail` while `line` is a prefix of it, otherwise the line itself becomes the trail.
 */
export function nextTrail<T>(trail: readonly T[], line: readonly T[]): readonly T[] {
  const isPrefix = line.length <= trail.length && line.every((move, index) => trail[index] === move);
  return isPrefix ? trail : line;
}
