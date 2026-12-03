import type { PerformanceRow } from '../../lib/game-review-rows';
import { formatScore, resultsLabel, scoreTone } from '../../lib/game-review';
import { plural } from '../../lib/plural';
import { EmptyState } from '../ui/empty-state';
import { ReviewListSkeleton } from './review-list-skeleton';
import { ReviewLoadError } from './review-load-error';
import { ReviewTabIntro } from './review-tab-intro';
import { SideSwatch } from './side-swatch';
import styles from './games.module.css';

export interface PerformanceTabProps {
  readonly rows: readonly PerformanceRow[];
  readonly loading: boolean;
  readonly error?: string | undefined;
  readonly selectedId?: string | undefined;
  readonly onSelect: (id: string) => void;
}

/** My results in the repertoire lines I reached most often. */
export function PerformanceTab({ rows, loading, error, selectedId, onSelect }: PerformanceTabProps) {
  if (loading) return <ReviewListSkeleton />;
  if (error !== undefined) return <ReviewLoadError message={error} />;
  return (
    <>
      <ReviewTabIntro
        title="View performance by opening"
        text="Your results in the lines of your repertoire you reached most often."
      />
      {rows.length === 0 ? (
        <EmptyState
          title="Not enough games yet"
          description="A line shows up here once at least three of your synced games followed it."
        />
      ) : (
        <ol className={styles.performance} aria-label="Performance by opening">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={styles.performanceRow}
                aria-pressed={row.id === selectedId}
                onClick={() => onSelect(row.id)}
              >
                <span className={styles.performanceHead}>
                  <SideSwatch side={row.side} />
                  <span className={styles.performanceName}>{row.name}</span>
                  <span className={styles.performanceGames}>{plural(row.games, 'game')}</span>
                </span>
                <span className={styles.performanceLine}>{row.lineSan}</span>
                <span className={styles.performanceStats}>
                  <ResultsBar row={row} />
                  <span className={styles.score} data-tone={scoreTone(row.score)}>
                    {formatScore(row.score)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** Won / drawn / lost from my side: green, grey, red. */
function ResultsBar({ row }: { readonly row: PerformanceRow }) {
  const label = resultsLabel(row);
  return (
    <span className={styles.results} role="img" aria-label={label} title={label}>
      <span className={styles.won} style={{ flexGrow: row.wins }} />
      <span className={styles.drawn} style={{ flexGrow: row.draws }} />
      <span className={styles.lost} style={{ flexGrow: row.losses }} />
    </span>
  );
}
