import type { ReactNode } from 'react';
import styles from './progress-bar.module.css';

export interface ProgressBarProps {
  /** 0..1 (clamped) */
  readonly value: number;
  /** text left of the value, e.g. "Coverage" */
  readonly label?: ReactNode;
  /** right-hand text; default the rounded percentage. Pass `null` to hide. */
  readonly valueLabel?: ReactNode | null;
  /** default 'accent' (amber) */
  readonly tone?: 'accent' | 'success' | 'info';
  /** 'md' (default, 8px) or 'sm' (4px) */
  readonly size?: 'sm' | 'md';
}

/**
 * Horizontal progress (coverage %, mastery %, daily goal).
 *
 * @example <ProgressBar value={0.03} label="Complete" />
 */
export function ProgressBar({ value, label, valueLabel, tone = 'accent', size = 'md' }: ProgressBarProps) {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const percent = Math.round(clamped * 100);
  const right = valueLabel === undefined ? `${percent}%` : valueLabel;
  return (
    <div className={styles.root}>
      {(label || right !== null) && (
        <div className={styles.labels}>
          {label && <span className={styles.label}>{label}</span>}
          {right !== null && <span className={styles.value}>{right}</span>}
        </div>
      )}
      <div
        className={`${styles.track} ${styles[size]}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={typeof label === 'string' ? label : undefined}
      >
        <div className={`${styles.fill} ${styles[tone]}`} style={{ width: `${clamped * 100}%` }} />
      </div>
    </div>
  );
}
