import styles from './practice.module.css';

export interface PracticeCountersProps {
  readonly due: number;
  readonly correct: number;
  readonly wrong: number;
}

/** `N Due` (clock, amber) · ✓ correct (green) · ✗ wrong (red). Each count pops when it changes. */
export function PracticeCounters({ due, correct, wrong }: PracticeCountersProps) {
  return (
    <div className={styles.counters} role="status" aria-live="polite">
      <span className={`${styles.counter} ${styles.due}`} title="Moves still due in this session">
        <ClockIcon />
        <span key={due} className={styles.count}>
          {due}
        </span>
        <span className={styles.counterLabel}>Due</span>
      </span>
      <span className={`${styles.counter} ${styles.right}`} title="Correct answers" aria-label={`${correct} correct`}>
        <Mark path="M5 12.5l4.5 4.5L19 7.5" />
        <span key={correct} className={styles.count}>
          {correct}
        </span>
      </span>
      <span className={`${styles.counter} ${styles.wrongCount}`} title="Wrong answers" aria-label={`${wrong} wrong`}>
        <Mark path="M6.5 6.5l11 11M17.5 6.5l-11 11" />
        <span key={wrong} className={styles.count}>
          {wrong}
        </span>
      </span>
    </div>
  );
}

function ClockIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" strokeLinecap="round" />
    </svg>
  );
}

function Mark({ path }: { readonly path: string }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={path} />
    </svg>
  );
}
