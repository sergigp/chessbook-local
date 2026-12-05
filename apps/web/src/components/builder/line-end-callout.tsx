import type { Side } from '@chessbook/domain/chess/side';
import type { Plan } from '@chessbook/domain/explorer/plan';
import type { LineEndAdvice } from '../../lib/line-end';
import { PlansList } from './plans-list';
import styles from './builder.module.css';

export interface LineEndCalloutProps {
  readonly advice: LineEndAdvice;
  readonly plans: readonly Plan[] | undefined;
  readonly plansLoading: boolean;
  readonly side: Side;
}

/** Where a winning line ends: the engine's best move, the material, the masters plans and both sides' assessment. */
export function LineEndCallout({ advice, plans, plansLoading, side }: LineEndCalloutProps) {
  return (
    <section className={styles.lineEnd} aria-label="Line end">
      <h3 className={styles.lineEndTitle}>{advice.title}</h3>
      {advice.bestMove && <p className={styles.lineEndText}>Engine's best move: {advice.bestMove}</p>}
      <p className={styles.lineEndText}>{advice.material}</p>
      <PlansList plans={plans} loading={plansLoading} side={side} />
      {advice.sections.map((section) => (
        <div key={section.title}>
          <h4 className={styles.lineEndSection}>{section.title}</h4>
          <ul className={styles.lineEndList} aria-label={section.title}>
            {section.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
