import type { Side } from '@chessbook/domain/chess/side';
import { sideSwatchLabel } from '../../lib/game-review';
import styles from './games.module.css';

export interface SideSwatchProps {
  readonly side: Side;
}

/** A white or black square: the side I played. */
export function SideSwatch({ side }: SideSwatchProps) {
  return <span className={styles.swatch} data-side={side} role="img" aria-label={sideSwatchLabel(side)} />;
}
