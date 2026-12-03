import { playLine } from '@chessbook/domain/chess/position';
import { Uci } from '@chessbook/domain/chess/uci';

/**
 * `?line=e2e4,e7e5` → the legal line it names; an empty line when the param is missing, malformed or illegal.
 *
 * @example parseLineParam(searchParams.get('line') ?? undefined)
 */
export function parseLineParam(param: string | undefined): Uci[] {
  if (!param) return [];
  const moves = param.split(',').map((move) => Uci.safeParse(move.trim()));
  if (moves.some((move) => !move.success)) return [];
  const line = moves.flatMap((move) => (move.success ? [move.data] : []));
  return playLine(line) ? line : [];
}

/** Query key / URL form of a line. */
export function lineKey(line: readonly string[]): string {
  return line.join(',');
}

/** True when `prefix` is the start of `line` (or equal). */
export function startsWithLine(line: readonly string[], prefix: readonly string[]): boolean {
  return prefix.length <= line.length && prefix.every((move, index) => line[index] === move);
}
