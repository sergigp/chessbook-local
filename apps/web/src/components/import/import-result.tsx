import type { ImportOutcome } from '../../lib/import-outcome';
import { importProblemsSummary, importResultSummary } from '../../lib/import-copy';
import { noNewMovesExplanation } from '../../lib/no-new-moves-explanation';
import { Button } from '../ui/button';
import styles from './import.module.css';

export interface ImportResultProps {
  readonly outcome: ImportOutcome;
  readonly onRepertoire: () => void;
  readonly onBuild: () => void;
  readonly onAgain: () => void;
}

/** What an import added, its figures and its problems, with where to go next. */
export function ImportResult({ outcome, onRepertoire, onBuild, onAgain }: ImportResultProps) {
  const summary = importResultSummary(outcome);
  return (
    <section className={styles.result} aria-live="polite">
      <h2 className={styles.resultTitle}>{summary.title}</h2>
      {summary.added === 0 && <p className={styles.help}>{noNewMovesExplanation(outcome)}</p>}
      <dl className={styles.stats}>
        {summary.stats.map((stat) => (
          <div key={stat.label} className={styles.stat}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}</dd>
          </div>
        ))}
      </dl>
      {summary.errors.length > 0 && (
        <details className={styles.errors}>
          <summary>{importProblemsSummary(summary.errors.length)}</summary>
          <ul>
            {summary.errors.map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </details>
      )}
      <div className={styles.resultActions}>
        <Button variant="primary" onClick={onRepertoire}>
          Back to the repertoire
        </Button>
        <Button onClick={onBuild}>Open the builder</Button>
        <Button variant="ghost" onClick={onAgain}>
          Import more
        </Button>
      </div>
    </section>
  );
}
