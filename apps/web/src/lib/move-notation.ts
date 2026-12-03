/** `3.Bc4` for White's ply 4, `3…Bc5` for Black's ply 5 (ply = 0-based index in the line). */
export function moveLabel(ply: number, san: string): string {
  const moveNumber = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? `${moveNumber}.${san}` : `${moveNumber}…${san}`;
}

/** `1.e4 e5 2.Nf3 Nc6`; an empty line is "Starting position". */
export function formatSanLine(sans: readonly string[]): string {
  if (sans.length === 0) return 'Starting position';
  return formatSansFrom(0, sans);
}

/** SANs numbered from `startPly`: `3.Bf4 e6 4.e3`, or `3…e6 4.e3` when it starts on Black's move. */
export function formatSansFrom(startPly: number, sans: readonly string[]): string {
  return sans
    .map((san, index) => {
      const ply = startPly + index;
      if (ply % 2 === 0) return moveLabel(ply, san);
      return index === 0 ? moveLabel(ply, san) : san;
    })
    .join(' ');
}
