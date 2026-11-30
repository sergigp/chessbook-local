import type { Side } from '@chessbook/domain/chess/side';

/**
 * A king of the repertoire's colour on a board-square tile.
 *
 * @example <SideIcon side="black" size={40} />
 */
export function SideIcon({ side, size = 36 }: { readonly side: Side; readonly size?: number }) {
  const piece = side === 'white' ? '#f4f4f2' : '#1b1b1e';
  const outline = side === 'white' ? '#2a2a2f' : '#d8d8dc';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={`${side} repertoire`}>
      <rect width="40" height="40" rx="8" fill={side === 'white' ? 'var(--board-dark)' : 'var(--board-light)'} />
      <g fill={piece} stroke={outline} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M20 7v6M17 10h6" fill="none" />
        <path d="M20 16c-2.4-3.6-9-2.4-9 2.6 0 3.4 3.2 6 4.2 9.4h9.6c1-3.4 4.2-6 4.2-9.4 0-5-6.6-6.2-9-2.6z" />
        <path d="M14.5 28h11l1 4.5h-13z" />
      </g>
    </svg>
  );
}
