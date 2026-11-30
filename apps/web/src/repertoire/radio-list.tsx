import type { ReactNode } from 'react';
import { Icon } from '../ui/icon';
import styles from './fields.module.css';

export interface RadioOption<T extends string> {
  readonly id: T;
  readonly title: ReactNode;
  readonly detail?: ReactNode;
  readonly note?: ReactNode;
}

/**
 * Stacked radio rows with a title, a muted detail and an explanation line.
 *
 * @example <RadioList label="Practice mode" options={MODES} value={mode} onChange={setMode} />
 */
export function RadioList<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly RadioOption<T>[];
  readonly value: T | undefined;
  readonly onChange: (value: T) => void;
}) {
  return (
    <div className={styles.radioList} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          className={styles.radio}
          onClick={() => onChange(option.id)}
        >
          <span className={styles.radioMark}>{option.id === value && <Icon name="check" size={14} />}</span>
          <span className={styles.radioText}>
            <span className={styles.radioTitle}>
              {option.title}
              {option.detail && <span className={styles.radioDetail}>{option.detail}</span>}
            </span>
            {option.note && <span className={styles.radioNote}>{option.note}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
