/** Display helpers shared by the repertoire screens. Pure, locale-independent. */

/** Whole percentage, `<1%` for small non-zero values. */
export function formatPercent(value: number): string {
  if (value > 0 && value < 0.005) return '<1%';
  return `${Math.round(value * 100)}%`;
}

/** Probability of reaching a position: one decimal under 10% (`4.2%`), whole above (`46%`). */
export function formatIncidence(value: number): string {
  const percent = value * 100;
  if (percent > 0 && percent < 0.1) return '<0.1%';
  return percent < 10 ? `${percent.toFixed(1)}%` : `${Math.round(percent)}%`;
}

/** Engine score from White's point of view in pawns with one decimal: `+0.3`, `-1.2`, `0.0`, `#3`, `#-2`. */
export function formatEval(score: { readonly cp?: number; readonly mate?: number } | undefined): string {
  if (!score) return '—';
  if (score.mate !== undefined) return `#${score.mate}`;
  if (score.cp === undefined) return '—';
  const pawns = Math.round(score.cp / 10) / 10;
  if (pawns === 0) return '0.0';
  return `${pawns > 0 ? '+' : '-'}${Math.abs(pawns).toFixed(1)}`;
}

/** `3.Bc4` for White's ply 4, `3…Bc5` for Black's ply 5 (ply = 0-based index in the line). */
export function moveLabel(ply: number, san: string): string {
  const moveNumber = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? `${moveNumber}.${san}` : `${moveNumber}…${san}`;
}

/** `1.e4 e5 2.Nf3 Nc6`; an empty line is "Starting position". */
export function formatSanLine(sans: readonly string[]): string {
  if (sans.length === 0) return 'Starting position';
  return sans.map((san, ply) => (ply % 2 === 0 ? `${ply / 2 + 1}.${san}` : san)).join(' ');
}

/** "Due now" / "Due in 3 hours" / "Due in 2 days"; undefined without a due date. */
export function formatDueIn(nextDueAt: string | undefined, now: Date): string | undefined {
  if (!nextDueAt) return undefined;
  const ms = new Date(nextDueAt).getTime() - now.getTime();
  if (ms <= 60_000) return 'Due now';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `Due in ${plural(minutes, 'minute')}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Due in ${plural(hours, 'hour')}`;
  return `Due in ${plural(Math.round(hours / 24), 'day')}`;
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}
