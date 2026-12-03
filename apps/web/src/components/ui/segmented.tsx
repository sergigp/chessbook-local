import type { ReactNode } from 'react';
import { moveFocus } from './move-focus';
import styles from './tabs.module.css';

export interface SegmentedProps<T extends string> {
  readonly options: readonly { readonly id: T; readonly label: ReactNode }[];
  readonly value: T;
  readonly onChange: (id: T) => void;
  readonly label?: string;
  /** default 'md' */
  readonly size?: 'sm' | 'md';
}

/**
 * Compact pill switch for mutually exclusive options (practice mode, coverage depth).
 *
 * @example <Segmented options={[{ id: 'white', label: 'White' }, { id: 'black', label: 'Black' }]} value={side} onChange={setSide} />
 */
export function Segmented<T extends string>({ options, value, onChange, label, size = 'md' }: SegmentedProps<T>) {
  return (
    <div className={`${styles.segmented} ${styles[size]}`} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          tabIndex={option.id === value ? 0 : -1}
          className={styles.segment}
          onClick={() => onChange(option.id)}
          onKeyDown={(event) => moveFocus(event, options, value, onChange)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
