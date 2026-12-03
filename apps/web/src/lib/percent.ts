/** Whole percentage, clamped to 0–100%, `<1%` for small non-zero values: `0.734` → `73%`. */
export function formatPercent(value: number): string {
  const clamped = Math.min(1, Math.max(0, value));
  if (clamped > 0 && clamped < 0.005) return '<1%';
  return `${Math.round(clamped * 100)}%`;
}

/** Probability of reaching a position: one decimal under 10% (`4.2%`), whole above (`46%`). */
export function formatIncidence(value: number): string {
  const percent = value * 100;
  if (percent > 0 && percent < 0.1) return '<0.1%';
  return percent < 10 ? `${percent.toFixed(1)}%` : `${Math.round(percent)}%`;
}
