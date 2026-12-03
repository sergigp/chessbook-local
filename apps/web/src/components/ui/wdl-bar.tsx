import type { Results } from '@chessbook/domain/explorer/results';
import { wdlPercentages } from '../../lib/wdl-percentages';
import styles from './wdl-bar.module.css';

export interface WdlBarProps {
  /** game counts, White's point of view */
  readonly results: Results;
  /** print the % inside the segments (default true); segments under 12% stay unlabeled */
  readonly showLabels?: boolean;
  /** 'md' (default, 18px with labels) or 'sm' (6px, no labels) */
  readonly size?: 'sm' | 'md';
}

const MIN_LABEL_PERCENT = 12;

/**
 * White / draw / Black horizontal bar, like chessbook's "Peer results".
 *
 * @example <WdlBar results={{ white: 520, draws: 180, black: 300 }} />
 */
export function WdlBar({ results, showLabels = true, size = 'md' }: WdlBarProps) {
  const percent = wdlPercentages(results);
  const total = results.white + results.draws + results.black;
  const labels = showLabels && size === 'md';
  const summary =
    total === 0 ? 'No games' : `White wins ${percent.white}%, draws ${percent.draws}%, Black wins ${percent.black}%`;
  if (total === 0) {
    return (
      <div className={`${styles.bar} ${styles[size]} ${styles.empty}`} role="img" aria-label={summary}>
        {labels && <span className={styles.emptyLabel}>No games</span>}
      </div>
    );
  }
  return (
    <div className={`${styles.bar} ${styles[size]}`} role="img" aria-label={summary} title={summary}>
      {(['white', 'draws', 'black'] as const).map((key) =>
        percent[key] > 0 ? (
          <span key={key} className={styles[key]} style={{ flexGrow: percent[key] }}>
            {labels && percent[key] >= MIN_LABEL_PERCENT ? `${percent[key]}%` : ''}
          </span>
        ) : null,
      )}
    </div>
  );
}
