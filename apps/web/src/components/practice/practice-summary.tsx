import { useState } from 'react';
import type { SessionSummary } from '@chessbook/domain/practice/session-summary';
import { Button } from '../ui/button';
import { ProgressBar } from '../ui/progress-bar';
import { formatDueIn } from '../../lib/due-in';
import { formatPercent } from '../../lib/percent';
import { plural } from '../../lib/plural';
import styles from './practice.module.css';

export interface PracticeSummaryProps {
  readonly summary?: SessionSummary;
  /** default: when the end screen appears */
  readonly now?: Date;
  readonly onContinue: () => void;
  /** omitted when another session would have nothing more to offer */
  readonly onKeepPracticing?: () => void;
}

/** End screen: "Practice complete!" with mastery, accuracy and when the next practice is due. */
export function PracticeSummary({ summary, now: nowProp, onContinue, onKeepPracticing }: PracticeSummaryProps) {
  const [now] = useState(() => nowProp ?? new Date());
  const practiced = summary?.practiced ?? 0;
  const dueIn = formatDueIn(summary?.nextDueAt, now);
  if (practiced === 0) {
    return (
      <div className={styles.summary}>
        <h2 className={styles.summaryTitle}>{dueIn === 'now' ? 'Daily goal reached' : 'You’re all caught up'}</h2>
        <p className={styles.summaryLine}>{emptyMessage(dueIn)}</p>
        <div className={styles.summaryActions}>
          <Button variant="primary" size="lg" block onClick={onContinue} autoFocus>
            Continue
          </Button>
          {onKeepPracticing && dueIn === 'now' && (
            <Button size="lg" block onClick={onKeepPracticing}>
              Keep practicing
            </Button>
          )}
        </div>
      </div>
    );
  }
  const mastery = summary?.mastery ?? 0;
  return (
    <div className={styles.summary}>
      <h2 className={styles.summaryTitle}>Practice complete!</h2>
      <div className={styles.mastery}>
        <span className={styles.masteryValue}>{formatPercent(mastery)}</span>
        <span className={styles.masteryLabel}>mastered</span>
      </div>
      <ProgressBar value={mastery} tone="success" hideValue />
      <ul className={styles.summaryList}>
        <li>You practiced {plural(practiced, 'move')}.</li>
        <li>
          You got {plural(summary?.correct ?? 0, 'move')} right on the first try (
          {formatPercent(summary?.accuracy ?? 0)}).
        </li>
        {dueIn && <li>Your next practice will be due {dueIn}.</li>}
      </ul>
      <div className={styles.summaryActions}>
        <Button variant="primary" size="lg" block onClick={onContinue} autoFocus>
          Continue
        </Button>
        {onKeepPracticing && (
          <Button size="lg" block onClick={onKeepPracticing}>
            Keep practicing
          </Button>
        )}
      </div>
    </div>
  );
}

function emptyMessage(dueIn: string | undefined): string {
  if (dueIn === 'now') return 'You’ve practiced your daily goal. More moves are due if you want to keep going.';
  if (dueIn) return `Nothing is due right now. Your next practice will be due ${dueIn}.`;
  return 'There are no moves to practice yet. Add moves to a repertoire first.';
}
