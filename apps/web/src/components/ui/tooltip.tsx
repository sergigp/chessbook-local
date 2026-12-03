import { useId, type ReactNode } from 'react';
import styles from './tooltip.module.css';

export interface TooltipProps {
  readonly content: ReactNode;
  /** default 'top' */
  readonly side?: 'top' | 'bottom';
  /** the trigger; should be focusable for keyboard users */
  readonly children: ReactNode;
}

/**
 * CSS-only hover/focus tooltip.
 *
 * @example <Tooltip content="Masters share"><span tabIndex={0}>34%</span></Tooltip>
 */
export function Tooltip({ content, side = 'top', children }: TooltipProps) {
  const id = useId();
  return (
    <span className={styles.wrapper} aria-describedby={id}>
      {children}
      <span id={id} role="tooltip" className={`${styles.tip} ${styles[side]}`}>
        {content}
      </span>
    </span>
  );
}
