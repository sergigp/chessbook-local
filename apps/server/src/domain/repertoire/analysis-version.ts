import type { RepertoireMove } from '@chessbook/domain/repertoire/repertoire-move';

/**
 * Identifies the inputs of a repertoire analysis: stored moves (with their disabled flag), threshold, band and winning
 * threshold.
 */
export function analysisVersion(
  moves: readonly RepertoireMove[],
  threshold: number,
  bandKey: string,
  winningThreshold: number,
): string {
  const content = [
    `${threshold}`,
    bandKey,
    `winning ${winningThreshold}`,
    ...moves.map((move) => `${move.epd}|${move.uci}|${move.mine ? 1 : 0}|${move.disabled ? 1 : 0}`).toSorted(),
  ].join('\n');
  return `${fnv1a(content, 0x811c9dc5)}${fnv1a(content, 0x01000193)}-${moves.length}`;
}

function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
