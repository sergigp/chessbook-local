import type { Side } from '@chessbook/domain/chess/side';
import type { Plan } from '@chessbook/domain/explorer/plan';
import { Skeleton } from '../../ui/skeleton';
import styles from './builder.module.css';

/** Plan sentences from master games, the emphasised part highlighted (arrows are drawn on the board). */
export function PlansList({
  plans,
  loading,
  side,
}: {
  readonly plans: readonly Plan[] | undefined;
  readonly loading: boolean;
  readonly side: Side;
}) {
  if (loading) {
    return (
      <div className={styles.plans} aria-hidden>
        <Skeleton width="70%" />
        <Skeleton width="55%" />
      </div>
    );
  }
  if (!plans || plans.length === 0) {
    return <p className={styles.plansEmpty}>No typical plans for {side} from master games here.</p>;
  }
  return (
    <ul className={styles.plans} aria-label="Typical plans">
      {plans.map((plan) => (
        <li key={`${plan.from}${plan.to}`} className={styles.plan}>
          <span className={styles.planArrow} aria-hidden />
          <span>{emphasise(plan.text, plan.emphasis)}</span>
        </li>
      ))}
    </ul>
  );
}

function emphasise(text: string, emphasis: string) {
  const index = emphasis ? text.indexOf(emphasis) : -1;
  if (index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <strong>{emphasis}</strong>
      {text.slice(index + emphasis.length)}
    </>
  );
}
