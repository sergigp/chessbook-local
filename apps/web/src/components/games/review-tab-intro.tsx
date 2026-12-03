import type { ReactNode } from 'react';
import styles from './games.module.css';

export interface ReviewTabIntroProps {
  readonly title: string;
  readonly text: string;
  readonly action?: ReactNode;
}

/** A review tab's heading and lead, with an optional action on the right. */
export function ReviewTabIntro({ title, text, action }: ReviewTabIntroProps) {
  return (
    <div className={styles.intro}>
      <div>
        <h3 className={styles.introTitle}>{title}</h3>
        <p className={styles.introText}>{text}</p>
      </div>
      {action}
    </div>
  );
}
