import type { ReactNode } from 'react';
import styles from './toggle.module.css';

export interface ToggleProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  /** visible label to the left of the switch */
  readonly label?: ReactNode;
  /** muted line under the label */
  readonly description?: ReactNode;
  readonly disabled?: boolean;
}

/**
 * On/off switch (`role="switch"`), optionally with a label row.
 *
 * @example <Toggle checked={showStats} onChange={setShowStats} label="Show stats" />
 */
export function Toggle({ checked, onChange, label, description, disabled }: ToggleProps) {
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={styles.switch}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.thumb} />
    </button>
  );
  if (!label) return control;
  return (
    <label className={styles.row}>
      <span className={styles.text}>
        <span>{label}</span>
        {description && <span className={styles.description}>{description}</span>}
      </span>
      {control}
    </label>
  );
}
