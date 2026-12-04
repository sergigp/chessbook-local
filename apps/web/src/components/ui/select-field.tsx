import { useId } from 'react';
import styles from './fields.module.css';

export interface SelectOption {
  readonly id: string;
  readonly label: string;
}

export interface SelectFieldProps {
  /** visible label, also the accessible name */
  readonly label: string;
  readonly value: string;
  readonly options: readonly SelectOption[];
  readonly onChange: (id: string) => void;
}

/**
 * Labelled native `<select>` styled with `fields.module.css` tokens.
 *
 * @example <SelectField label="Repertoire" value={id} options={[{ id: 'r1', label: 'Italian' }]} onChange={pick} />
 */
export function SelectField({ label, value, options, onChange }: SelectFieldProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      <select id={id} className={styles.input} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
