import type { Side } from '@chessbook/domain/chess/side';
import { formatScore, whiteShare } from '../../lib/engine-score';
import styles from './eval-bar.module.css';

export interface EvalBarProps {
  /** centipawns, White's point of view */
  readonly cp?: number;
  /** mate in N, White's point of view (negative = Black mates) */
  readonly mate?: number;
  /** the side shown at the bottom of the board; White's share grows from that end when 'white' */
  readonly orientation: Side;
  /** depth reached, shown in the tooltip */
  readonly depth?: number;
  /** dims the label while the engine is still searching */
  readonly thinking?: boolean;
}

/**
 * Vertical evaluation bar to sit next to the board (as tall as its parent). The score label sits on the
 * winning side's end.
 *
 * @example const evaluation = useStockfish(epd);
 *          <EvalBar cp={evaluation.cp} mate={evaluation.mate} depth={evaluation.depth} orientation="white" />
 */
export function EvalBar({ cp, mate, orientation, depth, thinking }: EvalBarProps) {
  const known = cp !== undefined || mate !== undefined;
  const share = whiteShare({ cp, mate });
  const whiteAhead = share >= 0.5;
  const label = formatScore({ cp, mate }).replace(/^[+-]/, '');
  const labelAtBottom = whiteAhead === (orientation === 'white');
  return (
    <div
      className={styles.bar}
      data-orientation={orientation}
      role="meter"
      aria-label="Engine evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share * 100)}
      aria-valuetext={known ? formatScore({ cp, mate }) : 'No evaluation'}
      title={known ? `${formatScore({ cp, mate })}${depth ? ` · depth ${depth}` : ''}` : 'Evaluating…'}
    >
      <div className={styles.white} style={{ height: `${share * 100}%` }} />
      <div className={styles.midline} />
      {known && (
        <span
          className={`${styles.label} ${labelAtBottom ? styles.bottom : styles.top} ${whiteAhead ? styles.onWhite : styles.onBlack}`}
          data-thinking={thinking || undefined}
        >
          {label}
        </span>
      )}
    </div>
  );
}
