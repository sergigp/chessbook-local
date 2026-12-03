/** An engine score from White's point of view. Exactly one of `cp` / `mate` is set when known. */
export interface EngineScore {
  readonly cp?: number;
  readonly mate?: number;
}

/** `+0.34`, `-1.20`, `0.00`, `M3`, `-M2`; `–` when unknown. */
export function formatScore(score: EngineScore): string {
  if (score.mate !== undefined) return score.mate < 0 ? `-M${Math.abs(score.mate)}` : `M${score.mate}`;
  if (score.cp === undefined) return '–';
  const pawns = score.cp / 100;
  if (Math.abs(pawns) < 0.005) return '0.00';
  return `${pawns > 0 ? '+' : '-'}${Math.abs(pawns).toFixed(Math.abs(pawns) >= 10 ? 1 : 2)}`;
}

/** Share of the bar White owns, 0..1 (Lichess winning-chances curve). 0.5 when unknown. */
export function whiteShare(score: EngineScore): number {
  // `mate 0` means the side to move is mated: +0 → White is mated, -0 (Black to move) → White mated Black.
  if (score.mate !== undefined) return score.mate > 0 || Object.is(score.mate, -0) ? 1 : 0;
  if (score.cp === undefined) return 0.5;
  return 1 / (1 + Math.exp(-0.00368208 * score.cp));
}

/** The score to record for a search: mate wins over centipawns; nothing before the engine has a score. */
export function recordableScore(score: EngineScore): { cp: number } | { mate: number } | undefined {
  if (score.mate !== undefined) return { mate: score.mate };
  if (score.cp !== undefined) return { cp: score.cp };
  return undefined;
}

/** Engine score from White's point of view in pawns with one decimal: `+0.3`, `-1.2`, `0.0`, `#3`, `#-2`. */
export function formatEval(score: EngineScore | undefined): string {
  if (!score) return '—';
  if (score.mate !== undefined) return `#${score.mate}`;
  if (score.cp === undefined) return '—';
  const pawns = Math.round(score.cp / 10) / 10;
  if (pawns === 0) return '0.0';
  return `${pawns > 0 ? '+' : '-'}${Math.abs(pawns).toFixed(1)}`;
}
