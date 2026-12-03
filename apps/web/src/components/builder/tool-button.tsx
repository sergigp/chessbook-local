import type { ReactNode } from 'react';
import { Icon } from '../ui/icon';
import styles from './builder.module.css';

export interface ToolButtonProps {
  /** shown pressed (a tool switched on) */
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly icon: 'bulb' | 'engine' | 'book' | 'flip' | 'chevron-left' | 'chevron-right';
  /** accessible name and tooltip, for an icon-only button */
  readonly label?: string;
  readonly children?: ReactNode;
}

/** A button of the toolbar under the builder board. */
export function ToolButton({ active, disabled, onClick, icon, label, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      className={styles.tool}
      aria-pressed={active}
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
      {children}
    </button>
  );
}
