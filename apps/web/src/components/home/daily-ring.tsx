import styles from '../../screens/home-screen.module.css';

const RADIUS = 34;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Daily goal progress ring: moves practiced today out of the goal. */
export function DailyRing({ done, goal }: { readonly done: number; readonly goal: number }) {
  const share = goal > 0 ? Math.min(1, done / goal) : 0;
  const complete = done >= goal && goal > 0;
  return (
    <div
      className={styles.ring}
      role="meter"
      aria-label="Daily goal"
      aria-valuemin={0}
      aria-valuemax={goal}
      aria-valuenow={Math.min(done, goal)}
      data-complete={complete || undefined}
    >
      <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden>
        <circle cx="42" cy="42" r={RADIUS} className={styles.ringTrack} />
        <circle
          cx="42"
          cy="42"
          r={RADIUS}
          className={styles.ringFill}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - share)}
        />
      </svg>
      <span className={styles.ringLabel}>
        <strong>{done}</strong>
        <span>of {goal}</span>
      </span>
      <span className={styles.ringCaption}>{complete ? 'Goal reached' : 'Daily goal'}</span>
    </div>
  );
}
