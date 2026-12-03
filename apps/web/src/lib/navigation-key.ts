/** The ply a navigation key leads to (← / → one ply, Home / End the ends of the line), undefined for other keys. */
export function targetPly(key: string, ply: number, maxPly: number): number | undefined {
  switch (key) {
    case 'ArrowLeft':
      return Math.max(0, ply - 1);
    case 'ArrowRight':
      return Math.min(maxPly, ply + 1);
    case 'Home':
      return 0;
    case 'End':
      return maxPly;
    default:
      return undefined;
  }
}
