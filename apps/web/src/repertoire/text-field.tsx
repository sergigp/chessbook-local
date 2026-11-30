import { useId, useState, type InputHTMLAttributes } from 'react';
import styles from './fields.module.css';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  readonly label: string;
  readonly value: string;
  /** called on Enter or blur when the text changed */
  readonly onCommit: (value: string) => void;
  /** returns an error message to show (and blocks the commit) */
  readonly validate?: (value: string) => string | undefined;
  readonly hint?: string;
}

/**
 * Labelled text input that keeps a draft and commits on Enter / blur (settings-style, no Save button).
 *
 * @example <TextField label="Name" value={repertoire.name} onCommit={(name) => rename.mutate(name)} />
 */
export function TextField({ label, value, onCommit, validate, hint, ...rest }: TextFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  const error = draft !== value ? validate?.(draft) : undefined;
  const commit = () => {
    if (draft === value || error) return;
    onCommit(draft);
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.fieldLabel}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        value={draft}
        aria-invalid={error ? true : undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') setDraft(value);
        }}
        {...rest}
      />
      {error ? <p className={styles.error}>{error}</p> : hint && <p className={styles.muted}>{hint}</p>}
    </div>
  );
}
